import type { ApplicationStatus, DisplayStatus, PaymentStatus, Role } from "./schema";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatRm(amount: string | number | null | undefined): string {
  if (amount === null || amount === undefined || amount === "") return "Amount not set yet";
  const value = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(value)) return "Amount not set yet";
  const formatted = value.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `RM ${formatted}`;
}

export function rentalQuote(start: string | null | undefined, end: string | null | undefined): { days: number; amount: string } | null {
  if (!start || !end) return null;
  const from = Date.parse(`${start.slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${end.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return null;
  const days = Math.round((to - from) / 86_400_000) + 1;
  const cents = Math.round((days * 8_000) / 30);
  return { days, amount: (cents / 100).toFixed(2) };
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [year, month, day] = iso.slice(0, 10).split("-");
  const index = Number(month) - 1;
  if (!year || !day || index < 0 || index > 11) return iso;
  return `${Number(day)} ${MONTHS[index]} ${year}`;
}

export function statusLabel(status: ApplicationStatus): string {
  if (status === "pending") return "Pending review";
  if (status === "accepted") return "Accepted";
  if (status === "ended") return "Ended";
  return "Rejected";
}

export function eventLabel(action: string): string {
  if (action === "submitted") return "Application submitted";
  if (action === "accepted") return "Accepted";
  if (action === "rejected") return "Rejected";
  if (action === "bay_assigned") return "Bay assigned";
  if (action === "amount_set") return "Amount set";
  if (action === "marked_paid") return "Payment marked paid";
  if (action === "letter_uploaded") return "Approval letter uploaded";
  if (action === "ended") return "Permit ended";
  return action;
}

export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function malaysiaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(new Date());
}

export function endingThisMonth(endDate: string, status: ApplicationStatus): boolean {
  if (status !== "accepted" || !endDate) return false;
  const today = malaysiaToday();
  const end = endDate.slice(0, 10);
  if (end < today) return false;
  return end.slice(0, 7) === today.slice(0, 7);
}

export function paymentLabel(status: PaymentStatus): string {
  if (status === "paid") return "Paid";
  if (status === "pending_verification") return "Waiting for verification";
  return "Unpaid";
}

export function bayLabel(status: DisplayStatus): string {
  if (status === "available") return "Open";
  if (status === "closed") return "Closed";
  return "Taken";
}

export function roleLabel(role: Role): string {
  if (role === "admin") return "Admin";
  if (role === "viewer") return "Viewer";
  return "Applicant";
}
