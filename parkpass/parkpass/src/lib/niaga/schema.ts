import { z } from "zod";
import { isRealDate } from "@/lib/parkpass/schema";

/**
 * Ruang Niaga form rules, shared by the browser and the server functions.
 * The database (migrations/0012_niaga.sql) repeats the security-relevant ones:
 * file ownership, the typhoid rule, dates, statuses.
 *
 * Messages are English; niagaError() in i18n.ts gives the BM wording.
 */

export const NIAGA_ROLES = ["admin", "viewer", "none"] as const;
export type NiagaRole = (typeof NIAGA_ROLES)[number];

export const NIAGA_STATUSES = ["pending", "approved", "rejected"] as const;
export type NiagaStatus = (typeof NIAGA_STATUSES)[number];

export const LOT_STATUSES = ["empty", "reserved", "occupied"] as const;
export type LotStatus = (typeof LOT_STATUSES)[number];

export const DOC_MODES = ["surat", "pekerja", "jualan", "pakej"] as const;
export type DocMode = (typeof DOC_MODES)[number];

export const FOOD_PREFIX = "Makanan";
export const MAX_BOOKING_DAYS = 180;

export function isFoodBusiness(type: string): boolean {
  return type.trim().toLowerCase().startsWith(FOOD_PREFIX.toLowerCase());
}

const text = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, message);

const phone = z
  .string()
  .trim()
  .min(7, "Enter a valid phone number")
  .max(30, "Enter a valid phone number")
  .regex(/^[0-9+()\-\s]+$/, "Enter a valid phone number");

const ic = z
  .string()
  .trim()
  .min(6, "Enter a valid IC or passport number")
  .max(20, "Enter a valid IC or passport number")
  .regex(/^[A-Za-z0-9\-\s]+$/, "Enter a valid IC or passport number");

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a real calendar date")
  .refine(isRealDate, "Enter a real calendar date");

const niagaPath = z
  .string()
  .regex(
    /^niaga\/[^/]+\/(receipt|document|typhoid)\/[A-Za-z0-9._-]{1,140}$/,
    "Upload the file again",
  );

export const workerSchema = z.object({
  name: text(2, 120, "Enter each worker's full name"),
  ic,
  phone,
  typhoidPath: niagaPath.nullable().optional(),
});
export type NiagaWorker = z.infer<typeof workerSchema>;

export const vehicleSchema = z.object({
  plate: z
    .string()
    .trim()
    .min(2, "Enter the vehicle plate")
    .max(20, "Enter the vehicle plate")
    .transform((value) => value.toUpperCase().replace(/\s+/g, " ")),
  model: text(1, 80, "Enter the vehicle model"),
  driverName: text(2, 120, "Enter the driver's name"),
  driverIc: ic,
  phone,
});
export type NiagaVehicle = z.infer<typeof vehicleSchema>;

export const saleItemSchema = z.object({
  item: text(1, 120, "Name each item you will sell"),
  quantity: text(1, 40, "Enter a weight or quantity for each item"),
  price: z
    .string()
    .trim()
    .regex(/^\d{1,6}(\.\d{1,2})?$/, "Enter a price such as 6.00"),
  notes: z.string().trim().max(120, "Keep notes under 120 characters").default(""),
});
export type NiagaSaleItem = z.infer<typeof saleItemSchema>;

/** Step 1: applicant and business. */
export const businessStep = z.object({
  applicantName: text(2, 120, "Enter your full name"),
  icNumber: ic,
  email: z.string().trim().email("Enter a valid email address").max(160),
  phonePersonal: phone,
  phoneOffice: z.string().trim().max(30).default(""),
  businessName: text(2, 160, "Enter the business name"),
  businessRegNo: text(3, 60, "Enter the SSM registration number"),
  businessType: text(2, 80, "Choose a business type"),
  businessAddress: text(5, 300, "Enter the business address"),
});

/** Step 2: lot and dates. */
export const placeStep = z.object({
  preferredFloor: z.union([z.literal(1), z.literal(2)]).nullable(),
  startDate: isoDate,
  endDate: isoDate,
  operatingHours: text(3, 60, "Enter your trading hours"),
});

export const niagaApplicationSchema = businessStep
  .merge(placeStep)
  .extend({
    workers: z.array(workerSchema).max(20, "At most 20 workers"),
    vehicles: z.array(vehicleSchema).max(10, "At most 10 vehicles"),
    salesItems: z
      .array(saleItemSchema)
      .min(1, "Add at least one item you will sell")
      .max(60, "At most 60 items"),
    receiptPath: niagaPath,
    documentPaths: z.array(niagaPath).max(6, "At most 6 supporting documents"),
  })
  .superRefine((value, ctx) => {
    if (value.endDate < value.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "The end date must be on or after the start date",
      });
    }
    if (daysBetween(value.startDate, value.endDate) > MAX_BOOKING_DAYS + 1) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "A booking can be at most 180 days",
      });
    }
    if (isFoodBusiness(value.businessType)) {
      value.workers.forEach((worker, index) => {
        if (!worker.typhoidPath) {
          ctx.addIssue({
            code: "custom",
            path: ["workers", index, "typhoidPath"],
            message: "Every worker handling food needs a typhoid certificate",
          });
        }
      });
    }
  });
export type NiagaApplicationInput = z.infer<typeof niagaApplicationSchema>;

export const decideSchema = z.object({
  id: z.string().min(1).max(80),
  action: z.enum(["approve", "reject", "reopen"]),
  lotId: z
    .string()
    .regex(/^L[12]-\d{2}$/)
    .nullable()
    .optional(),
  remarks: z.string().trim().max(600, "Keep the note under 600 characters").default(""),
});

export const lotActionSchema = z.object({
  lotId: z.string().regex(/^L[12]-\d{2}$/, "Lot not found"),
  action: z.enum(["reserve", "claim", "free"]),
  label: z.string().trim().max(80, "Keep the label under 80 characters").default(""),
  until: isoDate.nullable().optional(),
  note: z.string().trim().max(300, "Keep the note under 300 characters").default(""),
});

export const letterSchema = z.object({
  id: z.string().min(1).max(80),
  mode: z.enum(DOC_MODES),
  refNo: text(3, 60, "Enter the letter reference number"),
  dateMasihi: z.string().trim().max(60).default(""),
  dateHijri: z.string().trim().max(60).default(""),
  venue: z.string().trim().max(160).default(""),
  dailyRate: z.coerce.number().min(0, "Enter a daily rate").max(10000, "Enter a daily rate"),
  lotCount: z.coerce
    .number()
    .int()
    .min(1, "Number of lots must be between 1 and 10")
    .max(10, "Number of lots must be between 1 and 10"),
});

export const staffSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  role: z.enum(NIAGA_ROLES),
});

export const businessTypeSchema = z.object({
  name: text(2, 80, "Business type must be 2 to 80 characters"),
  remove: z.boolean().default(false),
});

/** Inclusive day count, as the old system and the letter use it. */
export function daysBetween(start: string, end: string): number {
  const a = Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10));
  const b = Date.UTC(+end.slice(0, 4), +end.slice(5, 7) - 1, +end.slice(8, 10));
  const days = Math.round((b - a) / 86_400_000) + 1;
  return days > 0 ? days : 1;
}

export function rentalFee(rate: number, lots: number, days: number): number {
  return Math.round(rate * lots * days * 100) / 100;
}

export const DEFAULT_DAILY_RATE = 15;
