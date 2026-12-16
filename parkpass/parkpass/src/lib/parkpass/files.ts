import { getBearerToken } from "@/lib/auth/client";
import { previewPathPrefix } from "@/lib/preview-path-prefix";
import { MAX_UPLOAD_BYTES } from "@/lib/parkpass/limits";

export type UploadKind =
  | "licence"
  | "insurance"
  | "road_tax"
  | "ic"
  | "receipt"
  | "letter"
  | "qr"
  | "bay"
  | "niaga_receipt"
  | "niaga_document"
  | "niaga_typhoid";

const MAX_IMAGE_EDGE = 2000;
const SHRINK_ABOVE_BYTES = 1.2 * 1024 * 1024;

function authHeaders(): HeadersInit {
  const token = getBearerToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function withPreviewPrefix(path: string): string {
  if (typeof window === "undefined") return path;
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname);
  if (!prefix || path.startsWith(`${prefix}/`) || path === prefix) return path;
  return `${prefix}${path.startsWith("/") ? path : `/${path}`}`;
}

export function apiUrl(path: string): string {
  return withPreviewPrefix(path);
}

export function storageUrl(path: string): string {
  const encoded = path
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
  return withPreviewPrefix(`/api/storage/${encoded}`);
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/**
 * Phone photos are often 4-10 MB. Redraw large images at a sensible size as
 * JPEG so they fit the upload limit and upload quickly on campus Wi-Fi. Falls
 * back to the original file whenever the browser cannot do it.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  if (typeof document === "undefined" || typeof createImageBitmap !== "function") return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file;
  }
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    if (longest <= MAX_IMAGE_EDGE && file.size <= SHRINK_ABOVE_BYTES) return file;
    for (const [edge, quality] of [
      [MAX_IMAGE_EDGE, 0.82],
      [1600, 0.7],
      [1200, 0.6],
    ] as const) {
      const scale = Math.min(1, edge / longest);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) return file;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await canvasToBlob(canvas, quality);
      if (!blob) return file;
      if (blob.size <= MAX_UPLOAD_BYTES || edge === 1200) {
        if (blob.size >= file.size && file.size <= MAX_UPLOAD_BYTES) return file;
        const name = file.name.replace(/\.[^.]+$/, "") || "photo";
        return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
      }
    }
    return file;
  } finally {
    bitmap.close();
  }
}

export async function uploadPrivateFile(
  original: File,
  kind: UploadKind,
  applicationId?: string,
): Promise<string> {
  const file = kind === "qr" ? original : await shrinkImage(original);
  if (file.size <= 0) throw new Error("That file is empty");
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("Each file must be 4MB or smaller");
  const body = new FormData();
  body.set("file", file);
  body.set("kind", kind);
  if (applicationId) body.set(kind === "bay" ? "slotId" : "applicationId", applicationId);
  const response = await fetch(withPreviewPrefix("/api/storage/upload"), {
    method: "POST",
    body,
    headers: authHeaders(),
    credentials: "same-origin",
  });
  const payload = (await response.json().catch(() => null)) as { path?: string; error?: string } | null;
  if (response.status === 413) throw new Error("File too large. Choose a smaller file.");
  if (!response.ok || !payload?.path) {
    throw new Error(payload?.error || "Upload failed");
  }
  return payload.path;
}

export function downloadName(path: string, fallback: string): string {
  const last = (path.split("/").pop() ?? "").replace(/[^a-zA-Z0-9._-]/g, "");
  const name = last.replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, "");
  if (/\.(pdf|png|jpe?g|webp)$/i.test(name)) return name;
  return fallback;
}

export async function fetchPrivateFile(path: string): Promise<{ url: string; mime: string }> {
  const file = await fetchPrivateBlob(path);
  return { url: URL.createObjectURL(file.blob), mime: file.mime };
}

async function fetchPrivateBlob(path: string): Promise<{ blob: Blob; mime: string }> {
  const response = await fetch(storageUrl(path), {
    headers: authHeaders(),
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error("Could not open that file");
  const mime = response.headers.get("content-type") || "application/octet-stream";
  const blob = new Blob([await response.arrayBuffer()], { type: mime });
  return { blob, mime };
}

function inPreviewFrame(): boolean {
  return typeof window !== "undefined" && window.parent !== window;
}

function triggerDownload(url: string, filename: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function openSavePopup(blob: Blob, filename: string, mime: string): boolean {
  let popup: Window | null = null;
  try {
    popup = window.open("", "_blank");
    if (!popup) return false;
    const doc = popup.document;
    doc.open();
    doc.write(
      "<!doctype html><html><head><meta charset='utf-8'><title>Save file</title><style>body{font-family:sans-serif;background:#171717;color:#f6f3ec;display:grid;place-items:center;min-height:100vh;margin:0}main{display:grid;gap:16px;justify-items:center;max-width:28rem;padding:24px;text-align:center}button{background:#f5c518;color:#1a1a1a;border:0;padding:14px 22px;font-size:18px;cursor:pointer}button:disabled{opacity:.5}</style></head><body><main><p id='msg'>Preparing the file…</p><button id='save' type='button' disabled>Save file</button></main></body></html>",
    );
    doc.close();
    void blob.arrayBuffer().then((buffer) => {
      const save = doc.getElementById("save");
      const msg = doc.getElementById("msg");
      if (!save || !msg) return;
      msg.textContent = `Ready: ${filename}`;
      save.removeAttribute("disabled");
      const start = () => {
        const file = new Blob([buffer], { type: mime || "application/octet-stream" });
        const url = URL.createObjectURL(file);
        const link = doc.createElement("a");
        link.href = url;
        link.download = filename;
        doc.body.appendChild(link);
        link.click();
        msg.textContent = "Check Chrome’s download bar if the file is not in your folder yet.";
      };
      save.addEventListener("click", start);
      start();
    }).catch(() => {
      const msg = doc.getElementById("msg");
      if (msg) msg.textContent = "Could not prepare that file.";
    });
    return true;
  } catch {
    popup?.close();
    return false;
  }
}

function saveFromPreview(blob: Blob, filename: string, mime: string, note: HTMLElement) {
  const opened = openSavePopup(blob, filename, mime);
  note.textContent = opened
    ? "A window opened. Click Save file there. Allow pop-ups for this site if you do not see it."
    : "Pop-up blocked. Allow pop-ups, or use Print and choose Save as PDF.";
  if (!opened) window.print();
}

async function renderPdf(target: HTMLElement, blob: Blob) {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = withPreviewPrefix(worker.default);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  for (let number = 1; number <= doc.numPages; number += 1) {
    const page = await doc.getPage(number);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(1100 / base.width, 1.6);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const context = canvas.getContext("2d");
    if (!context) continue;
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    target.append(canvas);
  }
}

function openFileViewer(blob: Blob, filename: string, mime: string) {
  document.getElementById("file-viewer")?.remove();
  const root = document.createElement("div");
  root.id = "file-viewer";
  root.className = "file-viewer";
  const bar = document.createElement("div");
  bar.className = "file-viewer-bar";
  const title = document.createElement("strong");
  title.textContent = filename;
  const note = document.createElement("p");
  note.className = "file-viewer-note";
  note.textContent = "The preview cannot save files by itself. Save file opens a browser window that can.";
  const save = document.createElement("button");
  save.type = "button";
  save.className = "btn btn-signal";
  save.textContent = "Save file";
  save.addEventListener("click", () => {
    saveFromPreview(blob, filename, mime, note);
  });
  const print = document.createElement("button");
  print.type = "button";
  print.className = "btn btn-ghost";
  print.textContent = "Print";
  print.addEventListener("click", () => window.print());
  const close = document.createElement("button");
  close.type = "button";
  close.className = "btn btn-ghost";
  close.textContent = "Close";
  close.addEventListener("click", () => root.remove());
  bar.append(title, save, print, close);
  root.append(bar, note);
  const pages = document.createElement("div");
  pages.className = "file-viewer-pages";
  root.append(pages);
  if (mime.startsWith("image/")) {
    const image = document.createElement("img");
    image.src = URL.createObjectURL(blob);
    image.alt = filename;
    pages.append(image);
  } else if (mime === "application/pdf" || filename.toLowerCase().endsWith(".pdf")) {
    note.textContent = "Opening the letter…";
    void renderPdf(pages, blob)
      .then(() => {
        note.textContent = "Click Save file. If a window opens, click Save file there too.";
      })
      .catch(() => {
        note.textContent = "Could not draw this PDF. Click Save file to download it anyway.";
      });
  }
  document.body.appendChild(root);
}

export function deliverFile(blob: Blob, filename: string, mime?: string) {
  const type = mime || blob.type || "application/octet-stream";
  const named = namedForMime(filename, type);
  const file = new Blob([blob], { type });
  if (inPreviewFrame()) {
    openFileViewer(file, named, type);
    return;
  }
  const url = URL.createObjectURL(file);
  triggerDownload(url, named);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function openPrivateFile(path: string) {
  const file = await fetchPrivateBlob(path);
  const named = namedForMime(downloadName(path, "document"), file.mime);
  if (inPreviewFrame()) {
    openFileViewer(file.blob, named, file.mime);
    return;
  }
  const url = URL.createObjectURL(file.blob);
  const opened = window.open(url, "_blank", "noopener,noreferrer");
  if (!opened) openFileViewer(file.blob, named, file.mime);
  else window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function downloadPrivateFile(path: string, filename: string) {
  const file = await fetchPrivateBlob(path);
  deliverFile(file.blob, filename, file.mime);
}

function namedForMime(filename: string, mime: string): string {
  if (/\.(pdf|png|jpe?g|webp)$/i.test(filename)) return filename;
  if (mime === "application/pdf") return `${filename}.pdf`;
  if (mime === "image/png") return `${filename}.png`;
  if (mime === "image/jpeg") return `${filename}.jpg`;
  if (mime === "image/webp") return `${filename}.webp`;
  return filename;
}
