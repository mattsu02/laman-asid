import { createServerFn } from "@tanstack/react-start";
import { getSql, type Sql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";
import { parkpassMessage } from "@/lib/parkpass/schema";
import {
  businessTypeSchema,
  decideSchema,
  letterSchema,
  lotActionSchema,
  niagaApplicationSchema,
  staffSchema,
  type DocMode,
  type LotStatus,
  type NiagaRole,
  type NiagaSaleItem,
  type NiagaStatus,
  type NiagaVehicle,
  type NiagaWorker,
} from "./schema";

/**
 * Ruang Niaga server functions. Every one runs behind authMiddleware and asks
 * the database for the caller's Niaga role; the SQL functions in
 * migrations/0012_niaga.sql check it again before changing anything.
 */

export type NiagaMe = { role: NiagaRole };

export type NiagaLotRef = { id: string; floor: 1 | 2; number: string };

export type NiagaEvent = {
  action: string;
  detail: string | null;
  at: string;
  actorName: string | null;
};

export type NiagaSummary = {
  id: string;
  refNo: string;
  businessName: string;
  applicantName: string;
  businessType: string;
  preferredFloor: 1 | 2 | null;
  startDate: string;
  endDate: string;
  status: NiagaStatus;
  lot: NiagaLotRef | null;
  submittedAt: string;
};

export type NiagaApplication = NiagaSummary & {
  icNumber: string;
  businessRegNo: string;
  operatingHours: string;
  phonePersonal: string;
  phoneOffice: string;
  email: string;
  businessAddress: string;
  workers: NiagaWorker[];
  vehicles: NiagaVehicle[];
  salesItems: NiagaSaleItem[];
  receiptPath: string | null;
  documentPaths: string[];
  dailyRate: number;
  lotCount: number;
  adminRemarks: string | null;
  letterRefNo: string | null;
  letterDateMasihi: string | null;
  letterDateHijri: string | null;
  venueText: string | null;
  decidedAt: string | null;
  events: NiagaEvent[];
};

export type NiagaStaffApplication = NiagaApplication & {
  accountEmail: string | null;
  imported: boolean;
};

export type NiagaLot = {
  id: string;
  floor: 1 | 2;
  number: string;
  status: LotStatus;
  applicationId: string | null;
  tenantName: string | null;
  tenantRef: string | null;
  tenantDates: { start: string; end: string } | null;
  reserveLabel: string | null;
  reserveUntil: string | null;
  reserveNote: string | null;
  claimLabel: string | null;
  claimNote: string | null;
};

export type NiagaLetterRecord = {
  id: number;
  applicationId: string;
  refNo: string;
  docMode: DocMode;
  businessName: string;
  savedAt: string;
  savedBy: string | null;
};

export type NiagaStaffMember = {
  email: string;
  name: string | null;
  role: "admin" | "viewer";
  joined: boolean;
};

type Result<T extends object = { ok: true }> = ({ ok: true } & T) | { ok: false; message: string };

function parse<T>(schema: {
  safeParse: (
    v: unknown,
  ) => { success: true; data: T } | { success: false; error: { issues: { message: string }[] } };
}) {
  return (input: unknown): T => {
    const parsed = schema.safeParse(input);
    if (!parsed.success)
      throw new Error(parsed.error.issues[0]?.message ?? "Check the form and try again");
    return parsed.data;
  };
}

function idInput(input: unknown): { id: string } {
  const id = (input as { id?: unknown } | null)?.id;
  if (typeof id !== "string" || id.length < 1 || id.length > 80)
    throw new Error("Application not found");
  return { id };
}

async function niagaRole(sql: Sql, userId: string): Promise<NiagaRole> {
  // ensure_user_role keeps ParkPass's own role row in step for new accounts.
  await sql`select ensure_user_role(${userId})`;
  const rows = await sql<{ role: string }>`select niaga_bootstrap(${userId}) as role`;
  const role = rows[0]?.role;
  return role === "admin" || role === "viewer" ? role : "none";
}

async function requireStaff(sql: Sql, userId: string): Promise<NiagaRole> {
  const role = await niagaRole(sql, userId);
  if (role === "none") throw new Error("Forbidden");
  return role;
}

async function requireAdmin(sql: Sql, userId: string): Promise<void> {
  if ((await niagaRole(sql, userId)) !== "admin") throw new Error("Forbidden");
}

type AppRow = {
  id: string;
  ref_no: string;
  user_id: string | null;
  claim_email: string | null;
  account_email: string | null;
  applicant_name: string;
  ic_number: string;
  business_name: string;
  business_reg_no: string;
  business_type: string;
  operating_hours: string;
  phone_personal: string;
  phone_office: string | null;
  email: string;
  business_address: string;
  preferred_floor: number | null;
  start_date: string;
  end_date: string;
  workers: unknown;
  vehicles: unknown;
  sales_items: unknown;
  receipt_path: string | null;
  document_paths: unknown;
  status: string;
  lot_id: string | null;
  lot_floor: number | null;
  lot_number: string | null;
  daily_rate: string;
  lot_count: number;
  admin_remarks: string | null;
  letter_ref_no: string | null;
  letter_date_masihi: string | null;
  letter_date_hijri: string | null;
  venue_text: string | null;
  decided_at: string | null;
  submitted_at: string;
  events: unknown;
};

const APP_SELECT = `
  select
    a.id, a.ref_no, a.user_id, a.claim_email, u.email as account_email,
    a.applicant_name, a.ic_number, a.business_name, a.business_reg_no, a.business_type,
    a.operating_hours, a.phone_personal, a.phone_office, a.email, a.business_address,
    a.preferred_floor, a.start_date::text as start_date, a.end_date::text as end_date,
    a.workers, a.vehicles, a.sales_items, a.receipt_path, a.document_paths,
    a.status, a.lot_id, l.floor as lot_floor, l.number as lot_number,
    a.daily_rate::text as daily_rate, a.lot_count, a.admin_remarks,
    a.letter_ref_no, a.letter_date_masihi, a.letter_date_hijri, a.venue_text,
    a.decided_at::text as decided_at, a.submitted_at::text as submitted_at,
    coalesce((
      select json_agg(json_build_object(
        'action', e.action, 'detail', e.detail, 'at', e.created_at,
        'actorName', case when e.actor_id = a.user_id then null else eu.name end
      ) order by e.created_at)
      from niaga_events e
      left join "user" eu on eu.id = e.actor_id
      where e.application_id = a.id
    ), '[]'::json) as events
  from niaga_applications a
  left join niaga_lots l on l.id = a.lot_id
  left join "user" u on u.id = a.user_id
`;

function asArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function asStatus(value: string): NiagaStatus {
  return value === "approved" || value === "rejected" ? value : "pending";
}

function asFloor(value: number | null): 1 | 2 | null {
  return value === 1 || value === 2 ? value : null;
}

function mapApp(row: AppRow): NiagaStaffApplication {
  const lotFloor = asFloor(row.lot_floor);
  return {
    id: row.id,
    refNo: row.ref_no,
    businessName: row.business_name,
    applicantName: row.applicant_name,
    businessType: row.business_type,
    preferredFloor: asFloor(row.preferred_floor),
    startDate: row.start_date,
    endDate: row.end_date,
    status: asStatus(row.status),
    lot:
      row.lot_id && lotFloor && row.lot_number
        ? { id: row.lot_id, floor: lotFloor, number: row.lot_number }
        : null,
    submittedAt: row.submitted_at,
    icNumber: row.ic_number,
    businessRegNo: row.business_reg_no,
    operatingHours: row.operating_hours,
    phonePersonal: row.phone_personal,
    phoneOffice: row.phone_office ?? "",
    email: row.email,
    businessAddress: row.business_address,
    workers: asArray<NiagaWorker>(row.workers),
    vehicles: asArray<NiagaVehicle>(row.vehicles),
    salesItems: asArray<NiagaSaleItem>(row.sales_items),
    receiptPath: row.receipt_path,
    documentPaths: asArray<string>(row.document_paths),
    dailyRate: Number(row.daily_rate) || 0,
    lotCount: row.lot_count,
    adminRemarks: row.admin_remarks,
    letterRefNo: row.letter_ref_no,
    letterDateMasihi: row.letter_date_masihi,
    letterDateHijri: row.letter_date_hijri,
    venueText: row.venue_text,
    decidedAt: row.decided_at,
    events: asArray<{
      action: string;
      detail: string | null;
      at: string;
      actorName: string | null;
    }>(row.events).map((e) => ({
      action: String(e.action),
      detail: e.detail ?? null,
      at: String(e.at),
      actorName: e.actorName ?? null,
    })),
    accountEmail: row.account_email ?? row.claim_email,
    imported: row.user_id === null,
  };
}

function toSummary(app: NiagaApplication): NiagaSummary {
  return {
    id: app.id,
    refNo: app.refNo,
    businessName: app.businessName,
    applicantName: app.applicantName,
    businessType: app.businessType,
    preferredFloor: app.preferredFloor,
    startDate: app.startDate,
    endDate: app.endDate,
    status: app.status,
    lot: app.lot,
    submittedAt: app.submittedAt,
  };
}

/** What an applicant sees of their own application. Staff-only fields stay out. */
function forApplicant(app: NiagaStaffApplication): NiagaApplication {
  const { accountEmail: _email, imported: _imported, ...rest } = app;
  return rest;
}

// ---------------------------------------------------------------------------
// Everyone

export const niagaMe = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<NiagaMe> => {
    const sql = await getSql();
    return { role: await niagaRole(sql, context.userId) };
  });

export const listBusinessTypes = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async (): Promise<string[]> => {
    const sql = await getSql();
    const rows = await sql<{
      name: string;
    }>`select name from niaga_business_types order by sort_order, name`;
    return rows.map((row) => row.name);
  });

export const submitNiaga = createServerFn({ method: "POST" })
  .validator(parse(niagaApplicationSchema))
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<Result<{ id: string; refNo: string }>> => {
    const sql = await getSql();
    await niagaRole(sql, context.userId);
    const id = crypto.randomUUID();
    const workers = data.workers.map((w) => ({ ...w, typhoidPath: w.typhoidPath || null }));
    try {
      const rows = await sql<{ ref_no: string }>`
        insert into niaga_applications (
          id, ref_no, user_id, applicant_name, ic_number, business_name, business_reg_no,
          business_type, operating_hours, phone_personal, phone_office, email, business_address,
          preferred_floor, start_date, end_date, workers, vehicles, sales_items,
          receipt_path, document_paths
        ) values (
          ${id}, 'pending', ${context.userId}, ${data.applicantName}, ${data.icNumber}, ${data.businessName},
          ${data.businessRegNo}, ${data.businessType}, ${data.operatingHours}, ${data.phonePersonal},
          ${data.phoneOffice || null}, ${data.email}, ${data.businessAddress}, ${data.preferredFloor},
          ${data.startDate}, ${data.endDate}, ${JSON.stringify(workers)}::jsonb,
          ${JSON.stringify(data.vehicles)}::jsonb, ${JSON.stringify(data.salesItems)}::jsonb,
          ${data.receiptPath}, ${JSON.stringify(data.documentPaths)}::jsonb
        )
        returning ref_no
      `;
      return { ok: true, id, refNo: rows[0]?.ref_no ?? "" };
    } catch (err) {
      return { ok: false, message: parkpassMessage(err) };
    }
  });

export const listMyNiaga = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<NiagaSummary[]> => {
    const sql = await getSql();
    await niagaRole(sql, context.userId);
    const rows = await sql.query<AppRow>(
      `${APP_SELECT} where a.user_id = $1 order by a.submitted_at desc`,
      [context.userId],
    );
    return rows.map((row) => toSummary(mapApp(row)));
  });

export const getMyNiaga = createServerFn({ method: "GET" })
  .validator(idInput)
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<NiagaApplication | null> => {
    const sql = await getSql();
    await niagaRole(sql, context.userId);
    const rows = await sql.query<AppRow>(`${APP_SELECT} where a.id = $1 and a.user_id = $2`, [
      data.id,
      context.userId,
    ]);
    return rows[0] ? forApplicant(mapApp(rows[0])) : null;
  });

// ---------------------------------------------------------------------------
// Staff

export const listNiagaApplications = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<NiagaStaffApplication[]> => {
    const sql = await getSql();
    await requireStaff(sql, context.userId);
    const rows = await sql.query<AppRow>(`${APP_SELECT} order by a.submitted_at desc limit 500`);
    return rows.map(mapApp);
  });

export const listNiagaLots = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<NiagaLot[]> => {
    const sql = await getSql();
    await requireStaff(sql, context.userId);
    const rows = await sql<{
      id: string;
      floor: number;
      number: string;
      status: string;
      application_id: string | null;
      business_name: string | null;
      ref_no: string | null;
      start_date: string | null;
      end_date: string | null;
      reserve_label: string | null;
      reserve_until: string | null;
      reserve_note: string | null;
      claim_label: string | null;
      claim_note: string | null;
    }>`
      select l.id, l.floor, l.number, l.status, l.application_id,
             a.business_name, a.ref_no, a.start_date::text as start_date, a.end_date::text as end_date,
             l.reserve_label, l.reserve_until::text as reserve_until, l.reserve_note,
             l.claim_label, l.claim_note
      from niaga_lots l
      left join niaga_applications a on a.id = l.application_id
      order by l.floor, l.number
    `;
    return rows.map((row) => ({
      id: row.id,
      floor: row.floor === 1 ? 1 : 2,
      number: row.number,
      status: row.status === "reserved" || row.status === "occupied" ? row.status : "empty",
      applicationId: row.application_id,
      tenantName: row.business_name,
      tenantRef: row.ref_no,
      tenantDates:
        row.start_date && row.end_date ? { start: row.start_date, end: row.end_date } : null,
      reserveLabel: row.reserve_label,
      reserveUntil: row.reserve_until,
      reserveNote: row.reserve_note,
      claimLabel: row.claim_label,
      claimNote: row.claim_note,
    }));
  });

export const decideNiaga = createServerFn({ method: "POST" })
  .validator(parse(decideSchema))
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<Result<{ mailError: string | null }>> => {
    const sql = await getSql();
    await requireAdmin(sql, context.userId);
    try {
      await sql`
        select niaga_decide(${context.userId}, ${data.id}, ${data.action}, ${data.lotId ?? null}, ${data.remarks})
      `;
    } catch (err) {
      return { ok: false, message: parkpassMessage(err) };
    }
    let mailError: string | null = null;
    if (data.action !== "reopen") {
      const rows = await sql.query<AppRow>(`${APP_SELECT} where a.id = $1`, [data.id]);
      if (rows[0]) {
        const { decisionMail } = await import("./mail.server");
        const { sendApplicantMail } = await import("@/lib/parkpass/mail.server");
        const app = mapApp(rows[0]);
        const mail = decisionMail(app);
        mailError = await sendApplicantMail(app.accountEmail ?? app.email, mail.subject, mail.text);
      }
    }
    return { ok: true, mailError };
  });

export const setNiagaLot = createServerFn({ method: "POST" })
  .validator(parse(lotActionSchema))
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<Result> => {
    const sql = await getSql();
    await requireAdmin(sql, context.userId);
    try {
      await sql`
        select niaga_set_lot(${context.userId}, ${data.lotId}, ${data.action}, ${data.label}, ${data.until ?? null}, ${data.note})
      `;
      return { ok: true };
    } catch (err) {
      return { ok: false, message: parkpassMessage(err) };
    }
  });

export const saveNiagaLetter = createServerFn({ method: "POST" })
  .validator(parse(letterSchema))
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<Result<{ letterId: number }>> => {
    const sql = await getSql();
    await requireAdmin(sql, context.userId);
    try {
      const rows = await sql<{ id: number }>`
        select niaga_save_letter(
          ${context.userId}, ${data.id}, ${data.mode}, ${data.refNo}, ${data.dateMasihi},
          ${data.dateHijri}, ${data.venue}, ${data.dailyRate}, ${data.lotCount}
        ) as id
      `;
      return { ok: true, letterId: Number(rows[0]?.id ?? 0) };
    } catch (err) {
      return { ok: false, message: parkpassMessage(err) };
    }
  });

export const listNiagaLetters = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<NiagaLetterRecord[]> => {
    const sql = await getSql();
    await requireStaff(sql, context.userId);
    const rows = await sql<{
      id: number;
      application_id: string;
      ref_no: string;
      doc_mode: string;
      business_name: string;
      saved_at: string;
      saved_by: string | null;
    }>`
      select n.id, n.application_id, n.ref_no, n.doc_mode, a.business_name,
             n.saved_at::text as saved_at, u.name as saved_by
      from niaga_letters n
      join niaga_applications a on a.id = n.application_id
      left join "user" u on u.id = n.saved_by
      order by n.saved_at desc
      limit 200
    `;
    return rows.map((row) => ({
      id: Number(row.id),
      applicationId: row.application_id,
      refNo: row.ref_no,
      docMode: (["surat", "pekerja", "jualan", "pakej"].includes(row.doc_mode)
        ? row.doc_mode
        : "surat") as DocMode,
      businessName: row.business_name,
      savedAt: row.saved_at,
      savedBy: row.saved_by,
    }));
  });

export const listNiagaStaff = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<NiagaStaffMember[]> => {
    const sql = await getSql();
    await requireAdmin(sql, context.userId);
    const rows = await sql<{ email: string; name: string | null; role: string; joined: boolean }>`
      select coalesce(i.email, lower(u.email)) as email, u.name, coalesce(s.role, i.role) as role,
             (s.user_id is not null) as joined
      from niaga_staff_invites i
      full join (niaga_staff s join "user" u on u.id = s.user_id)
        on lower(btrim(u.email)) = i.email
      order by 3, 1
    `;
    return rows
      .filter((row) => row.role === "admin" || row.role === "viewer")
      .map((row) => ({
        email: row.email,
        name: row.name,
        role: row.role as "admin" | "viewer",
        joined: row.joined,
      }));
  });

export const setNiagaStaff = createServerFn({ method: "POST" })
  .validator(parse(staffSchema))
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<Result> => {
    const sql = await getSql();
    await requireAdmin(sql, context.userId);
    try {
      await sql`select niaga_set_staff(${context.userId}, ${data.email}, ${data.role})`;
      return { ok: true };
    } catch (err) {
      return { ok: false, message: parkpassMessage(err) };
    }
  });

export const setBusinessType = createServerFn({ method: "POST" })
  .validator(parse(businessTypeSchema))
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<Result> => {
    const sql = await getSql();
    await requireAdmin(sql, context.userId);
    try {
      await sql`select niaga_set_business_type(${context.userId}, ${data.name}, ${data.remove})`;
      return { ok: true };
    } catch (err) {
      return { ok: false, message: parkpassMessage(err) };
    }
  });
