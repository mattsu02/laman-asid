import * as z from "zod";

// Don't let zod probe for eval support: the Content-Security-Policy blocks
// eval, and the probe would log a violation in every visitor's console.
z.config({ jitless: true });

export const ROLES = ["admin", "viewer", "applicant"] as const;
export type Role = (typeof ROLES)[number];

export const SLOT_STATUSES = ["available", "occupied", "closed"] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];

export type DisplayStatus = "available" | "taken" | "closed";
export type ApplicationStatus = "pending" | "accepted" | "rejected" | "ended";
export type PaymentStatus = "unpaid" | "pending_verification" | "paid";

const trimmed = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, message);

export function isRealDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2200) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Longest rental, counted from the start date to the end date (inclusive: 366 days). */
export const MAX_RENTAL_SPAN_DAYS = 365;

/** Today's date (YYYY-MM-DD) in Kuala Lumpur, regardless of the device's time zone. */
export function todayKL(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function daysBetween(start: string, end: string): number {
  const a = Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1, Number(start.slice(8, 10)));
  const b = Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5, 7)) - 1, Number(end.slice(8, 10)));
  return Math.round((b - a) / 86400000);
}

/** "abc  1234" -> "ABC 1234". Matches the database trigger. */
export function normalizePlate(value: string): string {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

/** "ABC 1234" and "abc-1234" are the same car. Matches plate_key() in SQL. */
export function plateKey(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export const applicationFieldObject = z.object({
  fullName: trimmed(2, 120, "Full name is required"),
  phone: z
    .string()
    .trim()
    .min(7, "Enter a valid phone number")
    .max(30, "Enter a valid phone number")
    .regex(/^[0-9+()\-\s]+$/, "Enter a valid phone number"),
  address: trimmed(5, 300, "Address is required"),
  vehiclePlate: z
    .string()
    .trim()
    .min(2, "Vehicle plate is required")
    .max(20, "Vehicle plate is required")
    .refine((value) => plateKey(value).length >= 2, "Vehicle plate is required")
    .transform(normalizePlate),
  vehicleModel: trimmed(1, 80, "Vehicle model is required"),
  vehicleColor: trimmed(1, 40, "Vehicle color is required"),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a real calendar date")
    .refine(isRealDate, "Enter a real calendar date"),
  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a real calendar date")
    .refine(isRealDate, "Enter a real calendar date"),
});

function datesInOrder(
  value: { startDate: string; endDate: string },
  ctx: z.RefinementCtx,
) {
  if (!isRealDate(value.startDate) || !isRealDate(value.endDate)) return;
  if (value.startDate < todayKL()) {
    ctx.addIssue({
      code: "custom",
      message: "Start date cannot be in the past",
      path: ["startDate"],
    });
  }
  if (value.endDate < value.startDate) {
    ctx.addIssue({
      code: "custom",
      message: "End date must be on or after the start date",
      path: ["endDate"],
    });
  } else if (daysBetween(value.startDate, value.endDate) > MAX_RENTAL_SPAN_DAYS) {
    ctx.addIssue({
      code: "custom",
      message: "A rental can be at most 12 months",
      path: ["endDate"],
    });
  }
}

export const applicationFieldsSchema = applicationFieldObject.superRefine(datesInOrder);

const storedPath = z.string().trim().min(3).max(300);

export const applicationSchema = applicationFieldObject
  .extend({
    licencePath: storedPath,
    insurancePath: storedPath,
    roadTaxPath: storedPath,
    icPath: storedPath,
  })
  .superRefine(datesInOrder);

export type ApplicationInput = z.infer<typeof applicationSchema>;

/** Longest rejection reason staff can send; the database enforces the same limit. */
export const REJECT_REASON_MAX = 500;

export const amountSchema = z
  .string()
  .trim()
  .regex(/^\d{1,6}(\.\d{1,2})?$/, "Enter a valid amount in RM");

export const zoneSchema = z.object({
  id: z.string().trim().max(80).optional(),
  dormName: z.string().trim().min(1, "Dorm name is required").max(40, "Dorm name is required"),
  buildingNumber: z.number().int().min(1).max(30),
  name: z.string().trim().min(1, "Building name is required").max(60, "Building name is required"),
  slotCount: z.number().int().min(1).max(40),
});

export type ZoneInput = z.infer<typeof zoneSchema>;

export function parkpassMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const tagged = raw.match(/PARKPASS: ([^\n]+)/);
  if (tagged?.[1]) return tagged[1].trim();
  if (/date\/time field value out of range|invalid input syntax for type date/i.test(raw)) {
    return "Enter a real calendar date";
  }
  if (/applications_one_active_slot|duplicate key value/i.test(raw)) {
    return "Slot not available";
  }
  console.error("[parkpass]", err);
  return "Something went wrong. Please try again.";
}

export function pageMeta(title: string, description: string) {
  return {
    meta: [
      { title },
      { name: "description", content: description },
    ],
  };
}
