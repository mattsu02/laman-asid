import { createServerFn } from "@tanstack/react-start";
import { getSql, type Sql } from "@/lib/db";
import { mailForReview, letterMail, sendApplicantMail, type MailApplication } from "@/lib/parkpass/mail.server";
import { authMiddleware } from "@/lib/auth/middleware";
import {
  REJECT_REASON_MAX,
  amountSchema,
  applicationSchema,
  parkpassMessage,
  zoneSchema,
  type ApplicationStatus,
  type DisplayStatus,
  type PaymentStatus,
  type Role,
  type SlotStatus,
} from "./schema";

export type PublicSlot = {
  id: string;
  code: string;
  status: DisplayStatus;
};

export type PublicZone = {
  id: string;
  dormName: string;
  buildingNumber: number;
  name: string;
  free: number;
  total: number;
  slots: PublicSlot[];
};

export type PublicDorm = {
  dormName: string;
  free: number;
  total: number;
  zones: PublicZone[];
};

export type PublicMap = {
  dorms: PublicDorm[];
  free: number;
  total: number;
};

export type PublicSlotDetail = {
  id: string;
  code: string;
  status: DisplayStatus;
  zoneId: string;
  zoneName: string;
  dormName: string;
  buildingNumber: number;
};

export type Me = {
  userId: string;
  email: string | null;
  name: string | null;
  role: Role;
};

export type MyApplication = {
  id: string;
  slotId: string | null;
  zoneName: string;
  dormName: string;
  slotCode: string;
  fullName: string;
  phone: string;
  address: string;
  vehiclePlate: string;
  vehicleModel: string;
  vehicleColor: string;
  startDate: string;
  endDate: string;
  status: ApplicationStatus;
  paymentAmount: string | null;
  paymentStatus: PaymentStatus;
  bayAssigned: boolean;
  receiptPath: string | null;
  letterPath: string | null;
  licencePath: string | null;
  insurancePath: string | null;
  roadTaxPath: string | null;
  icPath: string | null;
  createdAt: string;
  purgedAt: string | null;
  /** Why staff rejected it. Set only on rejected applications, until the 30-day purge. */
  rejectReason: string | null;
  events: AppEvent[];
};

export type AppEvent = {
  action: string;
  detail: string;
  at: string;
  actorName: string;
};

export type AssignableSlot = {
  id: string;
  label: string;
};

export type StaffApplication = MyApplication & {
  applicantEmail: string;
  applicantName: string;
};

export type StaffSlot = {
  id: string;
  code: string;
  status: SlotStatus;
  held: boolean;
  hasPhoto: boolean;
};

export type StaffZone = {
  id: string;
  dormName: string;
  buildingNumber: number;
  name: string;
  slots: StaffSlot[];
};

export type StaffUser = {
  id: string;
  name: string;
  email: string;
  role: Role | null;
};

type BoardRow = {
  zone_id: string;
  dorm_name: string;
  building_number: number;
  zone_name: string;
  slot_id: string;
  slot_code: string;
  display_status: string;
};

function asRole(value: string | null | undefined): Role | null {
  if (value === "admin" || value === "viewer" || value === "applicant") return value;
  return null;
}

function asDisplay(value: string): DisplayStatus {
  if (value === "available" || value === "closed" || value === "taken") return value;
  return "taken";
}

async function roleOf(sql: Sql, userId: string): Promise<Role> {
  const rows = await sql<{ role: string }>`select ensure_user_role(${userId}) as role`;
  const role = asRole(rows[0]?.role);
  if (!role) throw new Error("Something went wrong. Please try again.");
  return role;
}

function groupBoard(rows: BoardRow[]): PublicMap {
  const dorms: PublicDorm[] = [];
  for (const row of rows) {
    let dorm = dorms.find((item) => item.dormName === row.dorm_name);
    if (!dorm) {
      dorm = { dormName: row.dorm_name, free: 0, total: 0, zones: [] };
      dorms.push(dorm);
    }
    let zone = dorm.zones.find((item) => item.id === row.zone_id);
    if (!zone) {
      zone = {
        id: row.zone_id,
        dormName: row.dorm_name,
        buildingNumber: Number(row.building_number),
        name: row.zone_name,
        free: 0,
        total: 0,
        slots: [],
      };
      dorm.zones.push(zone);
    }
    const status = asDisplay(row.display_status);
    zone.slots.push({ id: row.slot_id, code: row.slot_code, status });
    zone.total += 1;
    dorm.total += 1;
    if (status === "available") {
      zone.free += 1;
      dorm.free += 1;
    }
  }
  const free = dorms.reduce((sum, dorm) => sum + dorm.free, 0);
  const total = dorms.reduce((sum, dorm) => sum + dorm.total, 0);
  return { dorms, free, total };
}

type AppRow = {
  id: string;
  slot_id: string | null;
  zone_name: string | null;
  dorm_name: string | null;
  slot_code: string | null;
  full_name: string | null;
  phone: string | null;
  address: string | null;
  vehicle_plate: string | null;
  vehicle_model: string | null;
  vehicle_color: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  payment_amount: string | null;
  payment_status: string;
  receipt_path: string | null;
  letter_path: string | null;
  licence_path: string | null;
  insurance_path: string | null;
  road_tax_path: string | null;
  ic_path: string | null;
  created_at: string;
  purged_at: string | null;
  reject_reason: string | null;
  applicant_email?: string | null;
  applicant_name?: string | null;
  events?: unknown;
};

function asEvents(value: unknown): AppEvent[] {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as { action?: unknown; detail?: unknown; at?: unknown; actorName?: unknown };
    if (typeof row.action !== "string" || typeof row.at !== "string") return [];
    return [{
      action: row.action,
      detail: typeof row.detail === "string" ? row.detail : "",
      at: row.at,
      actorName: typeof row.actorName === "string" && row.actorName ? row.actorName : "System",
    }];
  });
}

function mapApplication(row: AppRow): MyApplication {
  const status: ApplicationStatus =
    row.status === "accepted" || row.status === "rejected" || row.status === "ended" ? row.status : "pending";
  const paymentStatus: PaymentStatus =
    row.payment_status === "paid" || row.payment_status === "pending_verification"
      ? row.payment_status
      : "unpaid";
  return {
    id: row.id,
    slotId: row.slot_id,
    zoneName: row.zone_name ?? "",
    dormName: row.dorm_name ?? "",
    slotCode: row.slot_code ?? "",
    fullName: row.full_name ?? "",
    phone: row.phone ?? "",
    address: row.address ?? "",
    vehiclePlate: row.vehicle_plate ?? "",
    vehicleModel: row.vehicle_model ?? "",
    vehicleColor: row.vehicle_color ?? "",
    startDate: row.start_date ?? "",
    endDate: row.end_date ?? "",
    status,
    paymentAmount: row.payment_amount,
    paymentStatus,
    bayAssigned: Boolean(row.slot_id),
    receiptPath: row.receipt_path,
    letterPath: row.letter_path,
    licencePath: row.licence_path,
    insurancePath: row.insurance_path,
    roadTaxPath: row.road_tax_path,
    icPath: row.ic_path,
    createdAt: row.created_at,
    purgedAt: row.purged_at,
    rejectReason: row.reject_reason?.trim() || null,
    events: asEvents(row.events),
  };
}

export const listPublicMap = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<PublicMap> => {
    const sql = await getSql();
    await requireStaff(sql, context.userId);
    const rows = await sql<BoardRow>`select * from public_parking_board()`;
    return groupBoard(rows);
  });

export const getPublicSlot = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((slotId: unknown) => {
    if (typeof slotId !== "string" || slotId.trim().length === 0 || slotId.length > 80) {
      throw new Error("Slot not available");
    }
    return slotId.trim();
  })
  .handler(async ({ context, data }): Promise<{ slot: PublicSlotDetail | null }> => {
    const sql = await getSql();
    await requireStaff(sql, context.userId);
    const rows = await sql<BoardRow>`
      select * from public_parking_board() where slot_id = ${data}
    `;
    const row = rows[0];
    if (!row) return { slot: null };
    return {
      slot: {
        id: row.slot_id,
        code: row.slot_code,
        status: asDisplay(row.display_status),
        zoneId: row.zone_id,
        zoneName: row.zone_name,
        dormName: row.dorm_name,
        buildingNumber: Number(row.building_number),
      },
    };
  });

export const bootstrapMe = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Me> => {
    const sql = await getSql();
    const role = await roleOf(sql, context.userId);
    const users = await sql<{ email: string | null; name: string | null }>`
      select email, name from "user" where id = ${context.userId}
    `;
    return {
      userId: context.userId,
      email: users[0]?.email ?? null,
      name: users[0]?.name ?? null,
      role,
    };
  });

export const listMyApplications = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ applications: MyApplication[] }> => {
    const sql = await getSql();
    await roleOf(sql, context.userId);
    await sql`select expire_permits()`;
    const apps = await sql<AppRow>`
      select
        a.id,
        a.slot_id,
        z.name as zone_name,
        z.dorm_name,
        s.code as slot_code,
        a.full_name,
        a.phone,
        a.address,
        a.vehicle_plate,
        a.vehicle_model,
        a.vehicle_color,
        a.start_date::text as start_date,
        a.end_date::text as end_date,
        a.status,
        a.payment_amount::text as payment_amount,
        a.payment_status,
        a.receipt_path,
        a.letter_path,
        a.licence_path,
        a.insurance_path,
        a.road_tax_path,
        a.ic_path,
        to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as created_at,
        to_char(a.purged_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as purged_at,
        a.reject_reason,
        coalesce((
          select json_agg(json_build_object(
            'action', e.action,
            'detail', coalesce(e.detail, ''),
            'at', to_char(e.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
            'actorName', coalesce(nullif(btrim(u.name), ''), u.email, 'System')
          ) order by e.created_at)
          from application_events e
          left join "user" u on u.id = e.actor_id
          where e.application_id = a.id
        ), '[]'::json) as events
      from applications a
      left join slots s on s.id = a.slot_id
      left join zones z on z.id = s.zone_id
      where a.user_id = ${context.userId}
      order by a.created_at desc
    `;
    return { applications: apps.map((row) => hideBayUntilPaid(mapApplication(row))) };
  });

function hideBayUntilPaid(app: MyApplication): MyApplication {
  if (app.paymentStatus === "paid") return app;
  return {
    ...app,
    slotId: null,
    slotCode: "",
    zoneName: "",
    dormName: "",
    events: app.events.map((event) => {
      if (event.action === "bay_assigned") return { ...event, detail: "" };
      if (event.action !== "accepted") return event;
      const amount = event.detail.match(/RM [\d,.]+/);
      return { ...event, detail: amount?.[0] ?? "" };
    }),
  };
}

export const submitApplication = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const parsed = applicationSchema.safeParse(input);
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message ?? "Check the form and try again");
    }
    return parsed.data;
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true; id: string } | { ok: false; message: string }> => {
    const sql = await getSql();
    await roleOf(sql, context.userId);
    const id = crypto.randomUUID();
    try {
      await sql`
        insert into applications (
          id, user_id, full_name, phone, address,
          vehicle_plate, vehicle_model, vehicle_color, start_date, end_date,
          licence_path, insurance_path, road_tax_path, ic_path
        ) values (
          ${id},
          ${context.userId},
          ${data.fullName},
          ${data.phone},
          ${data.address},
          ${data.vehiclePlate},
          ${data.vehicleModel},
          ${data.vehicleColor},
          ${data.startDate},
          ${data.endDate},
          ${data.licencePath},
          ${data.insurancePath},
          ${data.roadTaxPath},
          ${data.icPath}
        )
      `;
      return { ok: true, id };
    } catch (err) {
      return { ok: false, message: parkpassMessage(err) };
    }
  });

export const sendReceipt = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    if (!input || typeof input !== "object") throw new Error("Application not found");
    const body = input as { applicationId?: unknown; receiptPath?: unknown };
    if (typeof body.applicationId !== "string" || typeof body.receiptPath !== "string") {
      throw new Error("Receipt file is missing");
    }
    return { applicationId: body.applicationId, receiptPath: body.receiptPath };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true } | { ok: false; message: string }> => {
    const sql = await getSql();
    await roleOf(sql, context.userId);
    try {
      await sql`
        select submit_payment_receipt(${context.userId}, ${data.applicationId}, ${data.receiptPath})
      `;
      return { ok: true };
    } catch (err) {
      return { ok: false, message: parkpassMessage(err) };
    }
  });

async function requireStaff(sql: Sql, userId: string): Promise<Role> {
  const role = await roleOf(sql, userId);
  if (role !== "admin" && role !== "viewer") throw new Error("Forbidden");
  return role;
}

async function requireAdmin(sql: Sql, userId: string): Promise<void> {
  const role = await roleOf(sql, userId);
  if (role !== "admin") throw new Error("Forbidden");
}

export const listStaffApplications = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ applications: StaffApplication[]; slots: AssignableSlot[] }> => {
    const sql = await getSql();
    await requireStaff(sql, context.userId);
    await sql`select expire_permits()`;
    const rows = await sql<AppRow>`
      select
        a.id,
        a.slot_id,
        z.name as zone_name,
        z.dorm_name,
        s.code as slot_code,
        a.full_name,
        a.phone,
        a.address,
        a.vehicle_plate,
        a.vehicle_model,
        a.vehicle_color,
        a.start_date::text as start_date,
        a.end_date::text as end_date,
        a.status,
        a.payment_amount::text as payment_amount,
        a.payment_status,
        a.receipt_path,
        a.letter_path,
        a.licence_path,
        a.insurance_path,
        a.road_tax_path,
        a.ic_path,
        to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as created_at,
        to_char(a.purged_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as purged_at,
        a.reject_reason,
        coalesce((
          select json_agg(json_build_object(
            'action', e.action,
            'detail', coalesce(e.detail, ''),
            'at', to_char(e.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
            'actorName', coalesce(nullif(btrim(u.name), ''), u.email, 'System')
          ) order by e.created_at)
          from application_events e
          left join "user" u on u.id = e.actor_id
          where e.application_id = a.id
        ), '[]'::json) as events,
        u.email as applicant_email,
        u.name as applicant_name
      from applications a
      left join slots s on s.id = a.slot_id
      left join zones z on z.id = s.zone_id
      join "user" u on u.id = a.user_id
      where public.is_staff(${context.userId})
      order by a.created_at desc
    `;
    const open = await sql<{ id: string; label: string }>`
      select
        s.id,
        z.name || ' · ' || s.code as label
      from slots s
      join zones z on z.id = s.zone_id
      where s.status = 'available'
        and not exists (
          select 1 from applications a
          where a.slot_id = s.id and a.status in ('pending', 'accepted')
        )
      order by
        case z.dorm_name when 'Dahlia' then 0 when 'Tualang' then 1 else 2 end,
        z.building_number,
        case when s.code ~ '[0-9]' then nullif(regexp_replace(s.code, '[^0-9]', '', 'g'), '')::int else 9999 end,
        s.code
    `;
    return {
      slots: open.map((row) => ({ id: row.id, label: row.label })),
      applications: rows.map((row) => ({
        ...mapApplication(row),
        applicantEmail: row.applicant_email ?? "",
        applicantName: row.applicant_name ?? "",
      })),
    };
  });

export type GatePermit = {
  fullName: string;
  vehiclePlate: string;
  vehicleModel: string;
  bay: string;
  endDate: string;
};

export const listGatePermits = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ permits: GatePermit[] }> => {
    const sql = await getSql();
    await requireStaff(sql, context.userId);
    await sql`select expire_permits()`;
    const rows = await sql<{
      full_name: string | null;
      vehicle_plate: string | null;
      vehicle_model: string | null;
      bay: string | null;
      end_date: string | null;
    }>`
      select
        a.full_name,
        a.vehicle_plate,
        a.vehicle_model,
        case
          when s.code is null then 'No bay'
          else z.name || ' · ' || s.code
        end as bay,
        a.end_date::text as end_date
      from applications a
      left join slots s on s.id = a.slot_id
      left join zones z on z.id = s.zone_id
      where a.status = 'accepted'
        and a.payment_status = 'paid'
        and a.end_date >= (timezone('Asia/Kuala_Lumpur', now()))::date
      order by a.vehicle_plate
    `;
    return {
      permits: rows.map((row) => ({
        fullName: row.full_name ?? "",
        vehiclePlate: row.vehicle_plate ?? "",
        vehicleModel: row.vehicle_model ?? "",
        bay: row.bay ?? "No bay",
        endDate: row.end_date ?? "",
      })),
    };
  });

export type PermitCheckStatus =
  | "valid"
  | "not_started"
  | "expired"
  | "unpaid"
  | "not_approved"
  | "not_found";

export type PermitCheck = {
  status: PermitCheckStatus;
  fullName: string;
  vehiclePlate: string;
  vehicleModel: string;
  vehicleColor: string;
  bay: string;
  startDate: string;
  endDate: string;
  today: string;
};

/**
 * Staff-only lookup behind the QR code on a student's digital permit. Decides
 * validity from today's date in Kuala Lumpur, so it is right even before the
 * nightly job has closed expired permits.
 */
export const checkPermit = createServerFn({ method: "GET" })
  .validator((input: unknown) => {
    const id = (input as { id?: unknown } | null)?.id;
    if (typeof id !== "string" || !/^[A-Za-z0-9-]{1,80}$/.test(id)) {
      return { id: "" };
    }
    return { id };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<PermitCheck> => {
    const sql = await getSql();
    await requireStaff(sql, context.userId);
    const todayRows = await sql<{ today: string }>`
      select (timezone('Asia/Kuala_Lumpur', now()))::date::text as today
    `;
    const today = todayRows[0]?.today ?? "";
    const empty: PermitCheck = {
      status: "not_found",
      fullName: "",
      vehiclePlate: "",
      vehicleModel: "",
      vehicleColor: "",
      bay: "",
      startDate: "",
      endDate: "",
      today,
    };
    if (!data.id) return empty;
    const rows = await sql<{
      status: string;
      payment_status: string;
      purged_at: string | null;
      full_name: string | null;
      vehicle_plate: string | null;
      vehicle_model: string | null;
      vehicle_color: string | null;
      bay: string | null;
      start_date: string | null;
      end_date: string | null;
    }>`
      select
        a.status,
        a.payment_status,
        a.purged_at::text as purged_at,
        a.full_name,
        a.vehicle_plate,
        a.vehicle_model,
        a.vehicle_color,
        case when s.code is null then null else z.name || ' · ' || s.code end as bay,
        a.start_date::text as start_date,
        a.end_date::text as end_date
      from applications a
      left join slots s on s.id = a.slot_id
      left join zones z on z.id = s.zone_id
      where a.id = ${data.id}
    `;
    const row = rows[0];
    if (!row) return empty;
    const details: PermitCheck = {
      ...empty,
      fullName: row.full_name ?? "",
      vehiclePlate: row.vehicle_plate ?? "",
      vehicleModel: row.vehicle_model ?? "",
      vehicleColor: row.vehicle_color ?? "",
      bay: row.bay ?? "",
      startDate: row.start_date ?? "",
      endDate: row.end_date ?? "",
    };
    let status: PermitCheckStatus;
    if (row.purged_at || row.status === "ended") status = "expired";
    else if (row.status !== "accepted") status = "not_approved";
    else if (row.payment_status !== "paid") status = "unpaid";
    else if (details.endDate && details.endDate < today) status = "expired";
    else if (details.startDate && details.startDate > today) status = "not_started";
    else status = "valid";
    return { ...details, status };
  });

export const reviewApplication = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    if (!input || typeof input !== "object") throw new Error("Application not found");
    const body = input as {
      applicationId?: unknown;
      action?: unknown;
      amount?: unknown;
      letterPath?: unknown;
      slotId?: unknown;
      reason?: unknown;
    };
    const action = body.action;
    if (
      action !== "accept" &&
      action !== "reject" &&
      action !== "mark_paid" &&
      action !== "set_amount" &&
      action !== "attach_letter" &&
      action !== "assign_slot"
    ) {
      throw new Error("Unknown action");
    }
    if (typeof body.applicationId !== "string" || body.applicationId.length === 0) {
      throw new Error("Application not found");
    }
    let amount: string | null = null;
    if (typeof body.amount === "string" && body.amount.trim() !== "") {
      const parsed = amountSchema.safeParse(body.amount);
      if (!parsed.success) throw new Error("Enter a valid amount in RM");
      amount = parsed.data;
    }
    const letterPath = typeof body.letterPath === "string" ? body.letterPath : null;
    const slotId = typeof body.slotId === "string" && body.slotId.trim() ? body.slotId.trim() : null;
    if (action === "assign_slot" && !slotId) throw new Error("Choose a parking bay");
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : null;
    if (action === "reject" && !reason) throw new Error("Write a reason for the applicant");
    if (reason && reason.length > REJECT_REASON_MAX) throw new Error("Keep the reason to 500 characters or fewer");
    return { applicationId: body.applicationId, action, amount, letterPath, slotId, reason: action === "reject" ? reason : null };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true; mailWarning?: string } | { ok: false; message: string }> => {
    const sql = await getSql();
    try {
      await requireAdmin(sql, context.userId);
      await sql`
        select admin_update_application(
          ${context.userId},
          ${data.applicationId},
          ${data.action},
          ${data.amount},
          ${data.letterPath},
          ${data.slotId},
          ${data.reason}
        )
      `;
      if (data.action === "accept" || data.action === "reject" || data.action === "mark_paid" || data.action === "attach_letter") {
        let mailWarning: string | null = null;
        try {
          mailWarning = await notifyApplicant(sql, data.applicationId, data.action);
        } catch (err) {
          console.error("applicant mail failed", err instanceof Error ? err.message : err);
          mailWarning = "The update was saved, but the email could not be sent.";
        }
        return mailWarning ? { ok: true, mailWarning } : { ok: true };
      }
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error && err.message === "Forbidden" ? "Forbidden" : parkpassMessage(err);
      return { ok: false, message };
    }
  });

async function notifyApplicant(
  sql: Sql,
  applicationId: string,
  action: "accept" | "reject" | "mark_paid" | "attach_letter",
): Promise<string | null> {
  const rows = await sql<{
    email: string | null;
    full_name: string | null;
    vehicle_plate: string | null;
    start_date: string | null;
    end_date: string | null;
    payment_amount: string | null;
    payment_status: string | null;
    zone_name: string | null;
    slot_code: string | null;
    reject_reason: string | null;
  }>`
    select
      u.email,
      a.full_name,
      a.vehicle_plate,
      a.start_date::text as start_date,
      a.end_date::text as end_date,
      a.payment_amount::text as payment_amount,
      a.payment_status,
      z.name as zone_name,
      s.code as slot_code,
      a.reject_reason
    from applications a
    join "user" u on u.id = a.user_id
    left join slots s on s.id = a.slot_id
    left join zones z on z.id = s.zone_id
    where a.id = ${applicationId}
  `;
  const row = rows[0];
  if (!row) return "The update was saved, but the applicant could not be emailed.";
  const mailRow: MailApplication = {
    email: row.email,
    fullName: row.full_name,
    vehiclePlate: row.vehicle_plate,
    startDate: row.start_date,
    endDate: row.end_date,
    paymentAmount: row.payment_amount,
    paymentStatus: row.payment_status,
    zoneName: row.zone_name,
    slotCode: row.slot_code,
    rejectReason: row.reject_reason,
  };
  const message = action === "attach_letter" ? letterMail(mailRow) : mailForReview(action, mailRow);
  if (!message) return null;
  if (action !== "attach_letter") return sendApplicantMail(row.email ?? "", message.subject, message.text);
  const files = await sql<{ mime: string; content: unknown }>`
    select o.mime, o.content
    from applications a
    join storage_objects o on o.path = a.letter_path
    where a.id = ${applicationId}
  `;
  const file = files[0];
  if (!file || file.mime !== "application/pdf") {
    return "The letter was saved, but it could not be attached to the email.";
  }
  const plate = (row.vehicle_plate ?? "parkir").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") || "parkir";
  return sendApplicantMail(row.email ?? "", message.subject, message.text, {
    filename: `surat-tawaran-${plate}.pdf`,
    content: Buffer.from(letterBytes(file.content)),
    contentType: "application/pdf",
  });
}

function letterBytes(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (typeof Buffer !== "undefined" && Buffer.isBuffer(value)) return new Uint8Array(value);
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (typeof value === "string") {
    if (value.startsWith("\\x")) return Uint8Array.from(Buffer.from(value.slice(2), "hex"));
    return Uint8Array.from(Buffer.from(value, "base64"));
  }
  throw new Error("Could not read the approval letter");
}

export const listStaffZones = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ zones: StaffZone[] }> => {
    const sql = await getSql();
    await requireStaff(sql, context.userId);
    await sql`select expire_permits()`;
    const rows = await sql<{
      id: string;
      dorm_name: string;
      building_number: number;
      name: string;
      slot_id: string | null;
      code: string | null;
      status: string | null;
      held: boolean | null;
      has_photo: boolean | null;
    }>`
      select
        z.id,
        z.dorm_name,
        z.building_number,
        z.name,
        s.id as slot_id,
        s.code,
        s.status,
        exists (
          select 1 from applications a
          where a.slot_id = s.id and a.status in ('pending', 'accepted')
        ) as held,
        exists (
          select 1 from storage_objects o where o.path = 'bays/' || s.id
        ) as has_photo
      from zones z
      left join slots s on s.zone_id = z.id
      where public.is_staff(${context.userId})
      order by
        case z.dorm_name when 'Dahlia' then 0 when 'Tualang' then 1 else 2 end,
        z.building_number,
        case when s.code ~ '[0-9]' then nullif(regexp_replace(s.code, '[^0-9]', '', 'g'), '')::int else 9999 end
    `;
    const zones: StaffZone[] = [];
    for (const row of rows) {
      let zone = zones.find((item) => item.id === row.id);
      if (!zone) {
        zone = {
          id: row.id,
          dormName: row.dorm_name,
          buildingNumber: Number(row.building_number),
          name: row.name,
          slots: [],
        };
        zones.push(zone);
      }
      if (row.slot_id && row.code && (row.status === "available" || row.status === "occupied" || row.status === "closed")) {
        zone.slots.push({
          id: row.slot_id,
          code: row.code,
          status: row.status,
          held: Boolean(row.held),
          hasPhoto: Boolean(row.has_photo),
        });
      }
    }
    return { zones };
  });

export const saveZone = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const parsed = zoneSchema.safeParse(input);
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the building and try again");
    return parsed.data;
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true; keptExtra: boolean } | { ok: false; message: string }> => {
    const sql = await getSql();
    try {
      await requireAdmin(sql, context.userId);
      const saved = await sql<{ id: string }>`
        select save_zone(
          ${context.userId},
          ${data.id ?? ""},
          ${data.dormName},
          ${data.buildingNumber},
          ${data.name},
          ${data.slotCount}
        ) as id
      `;
      const id = saved[0]?.id;
      if (!id) return { ok: false, message: "Something went wrong. Please try again." };
      const extra = await sql<{ n: number }>`
        select count(*)::int as n from slots
        where zone_id = ${id}
          and code ~ '^[0-9]+$'
          and code::int > ${data.slotCount}
      `;
      return { ok: true, keptExtra: Number(extra[0]?.n ?? 0) > 0 };
    } catch (err) {
      const message = err instanceof Error && err.message === "Forbidden" ? "Forbidden" : parkpassMessage(err);
      return { ok: false, message };
    }
  });

export const removeZone = createServerFn({ method: "POST" })
  .validator((id: unknown) => {
    if (typeof id !== "string" || id.trim() === "") throw new Error("Building not found");
    return id.trim();
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true } | { ok: false; message: string }> => {
    const sql = await getSql();
    try {
      await requireAdmin(sql, context.userId);
      await sql`select delete_zone(${context.userId}, ${data})`;
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error && err.message === "Forbidden" ? "Forbidden" : parkpassMessage(err);
      return { ok: false, message };
    }
  });

export const updateSlotStatus = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    if (!input || typeof input !== "object") throw new Error("Slot not found");
    const body = input as { slotId?: unknown; status?: unknown };
    if (typeof body.slotId !== "string") throw new Error("Slot not found");
    if (body.status !== "available" && body.status !== "occupied" && body.status !== "closed") {
      throw new Error("Unknown slot status");
    }
    return { slotId: body.slotId, status: body.status };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true } | { ok: false; message: string }> => {
    const sql = await getSql();
    try {
      await requireAdmin(sql, context.userId);
      await sql`select set_slot_status(${context.userId}, ${data.slotId}, ${data.status})`;
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error && err.message === "Forbidden" ? "Forbidden" : parkpassMessage(err);
      return { ok: false, message };
    }
  });

export const removeSlot = createServerFn({ method: "POST" })
  .validator((slotId: unknown) => {
    if (typeof slotId !== "string" || slotId.trim() === "") throw new Error("Slot not found");
    return slotId.trim();
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true } | { ok: false; message: string }> => {
    const sql = await getSql();
    try {
      await requireAdmin(sql, context.userId);
      await sql`select delete_slot(${context.userId}, ${data})`;
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error && err.message === "Forbidden" ? "Forbidden" : parkpassMessage(err);
      return { ok: false, message };
    }
  });

export const removeBayPhoto = createServerFn({ method: "POST" })
  .validator((slotId: unknown) => {
    if (typeof slotId !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(slotId)) throw new Error("Bay not found");
    return slotId;
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true } | { ok: false; message: string }> => {
    const sql = await getSql();
    try {
      await requireAdmin(sql, context.userId);
      await sql`select delete_bay_photo(${context.userId}, ${data})`;
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error && err.message === "Forbidden" ? "Forbidden" : parkpassMessage(err);
      return { ok: false, message };
    }
  });

export const listUsers = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ users: StaffUser[] }> => {
    const sql = await getSql();
    await requireAdmin(sql, context.userId);
    const rows = await sql<{ id: string; name: string; email: string; role: string | null }>`
      select u.id, u.name, u.email, r.role
      from "user" u
      left join user_roles r on r.user_id = u.id
      where public.has_role(${context.userId}, 'admin')
      order by u."createdAt" asc
    `;
    return {
      users: rows.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        role: asRole(row.role),
      })),
    };
  });

export const deletePerson = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    if (typeof input !== "string" || input.length === 0) throw new Error("User not found");
    return input;
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true } | { ok: false; message: string }> => {
    const sql = await getSql();
    try {
      await requireAdmin(sql, context.userId);
      await sql`select delete_person(${context.userId}, ${data})`;
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error && err.message === "Forbidden" ? "Forbidden" : parkpassMessage(err);
      return { ok: false, message };
    }
  });

export const assignRole = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    if (!input || typeof input !== "object") throw new Error("User not found");
    const body = input as { userId?: unknown; role?: unknown };
    if (typeof body.userId !== "string" || body.userId.length === 0) throw new Error("User not found");
    if (body.role !== "admin" && body.role !== "viewer" && body.role !== "applicant") {
      throw new Error("Unknown role");
    }
    return { userId: body.userId, role: body.role };
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }): Promise<{ ok: true } | { ok: false; message: string }> => {
    const sql = await getSql();
    try {
      await requireAdmin(sql, context.userId);
      await sql`select set_user_role(${context.userId}, ${data.userId}, ${data.role})`;
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error && err.message === "Forbidden" ? "Forbidden" : parkpassMessage(err);
      return { ok: false, message };
    }
  });
