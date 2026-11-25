import * as z from "zod";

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
    .transform((value) => value.toUpperCase()),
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
  if (value.endDate < value.startDate) {
    ctx.addIssue({
      code: "custom",
      message: "End date must be on or after the start date",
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
