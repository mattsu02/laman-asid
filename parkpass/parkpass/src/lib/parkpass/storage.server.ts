import { auth } from "@/lib/auth/server";
import { CrossSiteRequestError, assertRequestIsolation } from "@/lib/auth/isolation.server";
import { getSql } from "@/lib/db";
import { MAX_UPLOAD_BYTES } from "./limits";
import { parkpassMessage } from "./schema";

const DOC_KINDS = new Set(["licence", "insurance", "road_tax", "ic", "receipt"]);

/** Ruang Niaga uploads: niaga/<owner>/<folder>/<file>. See migrations/0012_niaga.sql. */
const NIAGA_KINDS: Record<string, string> = {
  niaga_receipt: "receipt",
  niaga_document: "document",
  niaga_typhoid: "typhoid",
};

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

function cleanPath(raw: string): string | null {
  if (!raw || raw.includes("\\") || raw.includes("\0")) return null;
  const parts = raw.split("/").filter((part) => part.length > 0);
  if (parts.length === 0) return null;
  if (parts.some((part) => part === "." || part === "..")) return null;
  return parts.join("/");
}

function sniff(bytes: Uint8Array): string | null {
  const head = Buffer.from(bytes.subarray(0, 1024)).toString("latin1");
  if (head.includes("%PDF-")) return "application/pdf";
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

function safeName(name: string) {
  const base = name.split(/[/\\]/).pop() ?? "file";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 60);
  return cleaned || "file";
}

function toBytes(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (typeof Buffer !== "undefined" && Buffer.isBuffer(value)) return new Uint8Array(value);
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (typeof value === "string") {
    if (value.startsWith("\\x")) return Uint8Array.from(Buffer.from(value.slice(2), "hex"));
    return Uint8Array.from(Buffer.from(value, "base64"));
  }
  throw new Error("Could not read that file");
}

async function userIdFrom(request: Request): Promise<string | null> {
  const session = await auth.api.getSession({ headers: request.headers });
  return session?.user?.id ?? null;
}

export async function handleStorage(request: Request): Promise<Response> {
  try {
    assertRequestIsolation(request);
  } catch (err) {
    if (err instanceof CrossSiteRequestError) return jsonError("Forbidden", 403);
    throw err;
  }
  const url = new URL(request.url);
  const prefix = "/api/storage/";
  if (!url.pathname.startsWith(prefix)) return jsonError("Not found", 404);
  const path = cleanPath(url.pathname.slice(prefix.length));
  if (!path) return jsonError("Not found", 404);

  const userId = await userIdFrom(request);
  if (!userId) return jsonError("Unauthorized", 401);

  if (request.method === "POST") {
    if (path !== "upload") return jsonError("Not found", 404);
    return storeUpload(request, userId);
  }
  if (request.method !== "GET") return jsonError("Not found", 404);
  return readObject(userId, path, url.searchParams.get("download") === "1");
}

async function readObject(userId: string, path: string, download: boolean): Promise<Response> {
  const sql = await getSql();
  await sql`select ensure_user_role(${userId})`;
  const rows = await sql<{ mime: string; content: unknown }>`
    select mime, content
    from storage_objects
    where path = ${path}
      and public.storage_can_read(${userId}, ${path})
  `;
  const row = rows[0];
  if (!row) return jsonError("Not found", 404);
  const mime = row.mime;
  if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(mime)) {
    return jsonError("Not found", 404);
  }
  let bytes: Uint8Array;
  try {
    bytes = toBytes(row.content);
  } catch {
    return jsonError("Could not open that file", 500);
  }
  const filename = (path.split("/").pop() ?? "file").replace(/[^a-zA-Z0-9._-]/g, "") || "file";
  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      "content-type": mime,
      "content-disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

async function storeUpload(request: Request, userId: string): Promise<Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Upload failed", 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("Choose a file", 400);
  if (file.size <= 0) return jsonError("That file is empty", 400);
  if (file.size > MAX_UPLOAD_BYTES) return jsonError("Each file must be 4MB or smaller", 400);

  const kind = String(form.get("kind") ?? "");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = sniff(bytes);
  if (!mime) return jsonError("Upload a PDF or an image", 400);

  const sql = await getSql();
  const roles = await sql<{ role: string }>`select ensure_user_role(${userId}) as role`;
  const role = roles[0]?.role;

  let path = "";
  let owner = userId;
  if (kind === "qr") {
    if (role !== "admin") return jsonError("Forbidden", 403);
    if (mime === "application/pdf") return jsonError("QR code must be an image", 400);
    path = "qr/payment";
  } else if (kind === "letter") {
    if (role !== "admin") return jsonError("Forbidden", 403);
    if (mime !== "application/pdf") return jsonError("Approval letter must be a PDF", 400);
    const applicationId = String(form.get("applicationId") ?? "");
    const apps = await sql<{ user_id: string }>`
      select user_id from applications where id = ${applicationId}
    `;
    const applicantId = apps[0]?.user_id;
    if (!applicantId) return jsonError("Application not found", 404);
    path = `letters/${applicantId}/${crypto.randomUUID()}.pdf`;
    owner = applicantId;
  } else if (kind === "bay") {
    if (role !== "admin") return jsonError("Forbidden", 403);
    if (mime === "application/pdf") return jsonError("Bay photo must be an image", 400);
    const slotId = String(form.get("slotId") ?? "");
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(slotId)) return jsonError("Bay not found", 404);
    path = `bays/${slotId}`;
  } else if (Object.hasOwn(NIAGA_KINDS, kind)) {
    path = `niaga/${userId}/${NIAGA_KINDS[kind]}/${crypto.randomUUID()}-${safeName(file.name)}`;
  } else if (DOC_KINDS.has(kind)) {
    if (mime !== "application/pdf" && !mime.startsWith("image/")) {
      return jsonError("Upload a PDF or an image", 400);
    }
    path = `${userId}/${kind}/${crypto.randomUUID()}-${safeName(file.name)}`;
  } else {
    return jsonError("Unknown file", 400);
  }

  try {
    await sql`
      select storage_put(${userId}, ${path}, ${owner}, ${mime}, ${Buffer.from(bytes).toString("base64")})
    `;
  } catch (err) {
    return jsonError(parkpassMessage(err), 400);
  }
  return Response.json({ path });
}
