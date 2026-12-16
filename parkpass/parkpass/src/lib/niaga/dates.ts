/**
 * Malay calendar text for Ruang Niaga letters and screens, ported from the old
 * Sistem Ruang Niaga. Dates are ISO yyyy-mm-dd and treated as calendar days
 * (no time zone shifts).
 */

export const MALAY_MONTHS = [
  "Januari",
  "Februari",
  "Mac",
  "April",
  "Mei",
  "Jun",
  "Julai",
  "Ogos",
  "September",
  "Oktober",
  "November",
  "Disember",
] as const;

const MALAY_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mac",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Ogo",
  "Sep",
  "Okt",
  "Nov",
  "Dis",
] as const;
const ENGLISH_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export const HIJRI_MONTHS_MALAY = [
  "Muharam",
  "Safar",
  "Rabiulawal",
  "Rabiulakhir",
  "Jamadilawal",
  "Jamadilakhir",
  "Rejab",
  "Syaaban",
  "Ramadan",
  "Syawal",
  "Zulkaedah",
  "Zulhijjah",
] as const;

export const HIJRI_MONTHS_JAWI = [
  "محرم",
  "صفر",
  "ربيع الأول",
  "ربيع الآخر",
  "جمادى الأولى",
  "جمادى الآخرة",
  "رجب",
  "شعبان",
  "رمضان",
  "شوال",
  "ذو القعدة",
  "ذو الحجة",
] as const;

type Ymd = { y: number; m: number; d: number };

function parts(iso: string): Ymd | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

/** "28 Mac 2026" */
export function formatMalayDate(iso: string | null | undefined): string {
  const p = iso ? parts(iso) : null;
  if (!p) return "-";
  return `${p.d} ${MALAY_MONTHS[p.m - 1]} ${p.y}`;
}

/** Short screen form: "5 Apr 2026" in BM or EN. */
export function formatShort(iso: string | null | undefined, lang: "ms" | "en"): string {
  const p = iso ? parts(iso) : null;
  if (!p) return "-";
  const months = lang === "ms" ? MALAY_MONTHS_SHORT : ENGLISH_MONTHS_SHORT;
  return `${p.d} ${months[p.m - 1]} ${p.y}`;
}

/** Short range for lists: "5 hingga 25 Apr 2026" / "5 to 25 Apr 2026". */
export function formatShortRange(start: string, end: string, lang: "ms" | "en"): string {
  const s = parts(start);
  const e = parts(end);
  if (!s || !e) return "-";
  const months = lang === "ms" ? MALAY_MONTHS_SHORT : ENGLISH_MONTHS_SHORT;
  const to = lang === "ms" ? "hingga" : "to";
  if (s.y === e.y && s.m === e.m) {
    return s.d === e.d
      ? `${s.d} ${months[s.m - 1]} ${s.y}`
      : `${s.d} ${to} ${e.d} ${months[e.m - 1]} ${e.y}`;
  }
  if (s.y === e.y) return `${s.d} ${months[s.m - 1]} ${to} ${e.d} ${months[e.m - 1]} ${e.y}`;
  return `${s.d} ${months[s.m - 1]} ${s.y} ${to} ${e.d} ${months[e.m - 1]} ${e.y}`;
}

/** Letter form: "1 – 30 April 2026", as the old letters printed it. */
export function formatMalayDateRange(
  start: string | null | undefined,
  end: string | null | undefined,
): string {
  const s = start ? parts(start) : null;
  const e = end ? parts(end) : null;
  if (!s || !e) return "-";
  const sm = MALAY_MONTHS[s.m - 1];
  const em = MALAY_MONTHS[e.m - 1];
  if (s.y === e.y && s.m === e.m) {
    return s.d === e.d ? `${s.d} ${sm} ${s.y}` : `${s.d} – ${e.d} ${sm} ${s.y}`;
  }
  if (s.y === e.y) return `${s.d} ${sm} – ${e.d} ${em} ${s.y}`;
  return `${s.d} ${sm} ${s.y} – ${e.d} ${em} ${e.y}`;
}

export function toJawiNumerals(input: string | number): string {
  const digits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  return String(input).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}

/** Today's date in Kuala Lumpur as yyyy-mm-dd. */
export function todayKL(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(now);
}

/** Hijri date in Jawi, e.g. "٩ شوال ١٤٤٧هـ" (Umm al-Qura calendar). */
export function hijriJawi(iso: string = todayKL()): string {
  const p = parts(iso);
  if (!p) return "";
  try {
    const date = new Date(Date.UTC(p.y, p.m - 1, p.d, 12));
    const fmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      day: "numeric",
      month: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).formatToParts(date);
    const day = fmt.find((x) => x.type === "day")?.value ?? "1";
    const month = Number.parseInt(fmt.find((x) => x.type === "month")?.value ?? "1", 10);
    const year = (fmt.find((x) => x.type === "year")?.value ?? "").replace(/\D/g, "");
    const name = HIJRI_MONTHS_JAWI[(month - 1 + 12) % 12] ?? HIJRI_MONTHS_JAWI[0];
    return `${toJawiNumerals(day)} ${name} ${toJawiNumerals(year)}هـ`;
  } catch {
    return "";
  }
}

/** Older records stored "9 Syawal 1447H"; show them in Jawi like new ones. */
export function normalizeHijriToJawi(raw: string | null | undefined): string {
  if (!raw) return "";
  const str = raw.trim();
  const monthIdx = HIJRI_MONTHS_MALAY.findIndex((m) => new RegExp(`\\b${m}\\b`, "i").test(str));
  if (monthIdx === -1) return str;
  const yearMatch = str.match(/\b(1[345]\d{2})\s*H?\b/i);
  const rest = yearMatch ? str.replace(yearMatch[0], "") : str;
  const dayMatch = rest.match(/\b(\d{1,2})\b/);
  return `${toJawiNumerals(dayMatch?.[1] ?? "1")} ${HIJRI_MONTHS_JAWI[monthIdx]} ${toJawiNumerals(yearMatch?.[1] ?? "")}هـ`;
}
