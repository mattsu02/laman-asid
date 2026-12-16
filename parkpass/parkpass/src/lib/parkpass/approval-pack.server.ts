import { auth } from "@/lib/auth/server";
import { CrossSiteRequestError, assertRequestIsolation } from "@/lib/auth/isolation.server";
import { getSql } from "@/lib/db";
import { formatRm } from "@/lib/parkpass/format";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import evolusiB64 from "./letterhead/evolusi.png.b64?raw";
import uitmB64 from "./letterhead/uitm-dengkil.png.b64?raw";
import isoHatikuB64 from "./letterhead/iso-hatiku.png.b64?raw";
import jawi01 from "./letterhead/jawi/01.png.b64?raw";
import jawi02 from "./letterhead/jawi/02.png.b64?raw";
import jawi03 from "./letterhead/jawi/03.png.b64?raw";
import jawi04 from "./letterhead/jawi/04.png.b64?raw";
import jawi05 from "./letterhead/jawi/05.png.b64?raw";
import jawi06 from "./letterhead/jawi/06.png.b64?raw";
import jawi07 from "./letterhead/jawi/07.png.b64?raw";
import jawi08 from "./letterhead/jawi/08.png.b64?raw";
import jawi09 from "./letterhead/jawi/09.png.b64?raw";
import jawi10 from "./letterhead/jawi/10.png.b64?raw";
import jawi11 from "./letterhead/jawi/11.png.b64?raw";
import jawi12 from "./letterhead/jawi/12.png.b64?raw";
import { PAYMENT } from "@/lib/parkpass/payment";

const REF = "100-UITMSEL(JKTSRN.1/1)";
const PAGE_W = 595.28;
const PAGE_H = 841.89;

type PackRow = {
  id: string;
  full_name: string | null;
  address: string | null;
  start_date: string | null;
  end_date: string | null;
  payment_amount: string | null;
  vehicle_plate: string | null;
  zone_name: string | null;
  dorm_name: string | null;
  slot_code: string | null;
  licence_path: string | null;
  insurance_path: string | null;
  road_tax_path: string | null;
  ic_path: string | null;
  receipt_path: string | null;
};

type Stored = { mime: string; content: unknown };

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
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

function slashDate(iso: string | null): string {
  if (!iso) return "—";
  const [year, month, day] = iso.slice(0, 10).split("-");
  if (!year || !month || !day) return iso;
  return `${Number(day)}/${Number(month)}/${year}`;
}

const JAWI_B64 = [jawi01, jawi02, jawi03, jawi04, jawi05, jawi06, jawi07, jawi08, jawi09, jawi10, jawi11, jawi12];
const GREGORIAN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const HIJRI_LEAP_YEARS = new Set([2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29]);

function gregorianToJd(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

function isHijriLeap(year: number): boolean {
  return HIJRI_LEAP_YEARS.has(((year - 1) % 30) + 1);
}

/** Civil Hijri date used on UiTM letters. 15 September 2026 is 3 Rabiulakhir 1448H. */
function hijriFromCivil(year: number, month: number, day: number): { day: number; month: number; year: number } {
  const days = gregorianToJd(year, month, day) - 1948439;
  const cycle = Math.floor(days / 10631);
  let rem = days - cycle * 10631;
  let hy = cycle * 30 + 1;
  while (true) {
    const len = isHijriLeap(hy) ? 355 : 354;
    if (rem < len) break;
    rem -= len;
    hy += 1;
  }
  const lengths = [30, 29, 30, 29, 30, 29, 30, 29, 30, 29, 30, isHijriLeap(hy) ? 30 : 29];
  let hm = 0;
  while (hm < 11 && rem >= lengths[hm]) {
    rem -= lengths[hm];
    hm += 1;
  }
  return { day: rem + 1, month: hm + 1, year: hy };
}

function issuedOn(date: Date): { hijri: string; monthIndex: number; gregorian: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    day: "numeric",
    month: "numeric",
    year: "numeric",
  }).formatToParts(date);
  const num = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const day = num("day");
  const month = num("month");
  const year = num("year");
  const hijri = hijriFromCivil(year, month, day);
  return {
    hijri: `${hijri.year}H ${hijri.day}`,
    monthIndex: hijri.month - 1,
    gregorian: `${day} ${GREGORIAN_MONTHS[month - 1]} ${year}`,
  };
}

function kolej(name: string | null): string {
  const value = name?.trim();
  if (!value) return "Belum ditetapkan";
  return /^kolej\b/i.test(value) ? value : `Kolej ${value}`;
}

function petakCode(code: string): string {
  return code.replace(/\s+/g, "");
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [""];
}

function logoBytes(raw: string): Uint8Array {
  return Uint8Array.from(Buffer.from(raw.replace(/\s+/g, ""), "base64"));
}

function drawFooter(page: PDFPage, font: PDFFont, bold: PDFFont, mark: PDFImage) {
  page.drawLine({
    start: { x: 48, y: 86 },
    end: { x: PAGE_W - 48, y: 86 },
    thickness: 0.8,
    color: rgb(0, 0, 0),
  });
  const lines = [
    "Universiti Teknologi MARA",
    "Cawangan Selangor Kampus Dengkil",
    "43600 Dengkil, Selangor, MALAYSIA",
    "Tel: (+603) 5924 5200 / 5213",
    "E-mel: penolongrektordengkil@uitm.edu.my",
    "Laman web: https://selangor.uitm.edu.my",
  ];
  let y = 72;
  lines.forEach((line, index) => {
    page.drawText(line, { x: 48, y, size: 8, font: index === 0 ? bold : font, color: rgb(0, 0, 0) });
    y -= 10;
  });
  const markH = 68;
  const markW = mark.width * (markH / mark.height);
  page.drawImage(mark, {
    x: PAGE_W - 48 - markW,
    y: 10,
    width: markW,
    height: markH,
  });
}

function drawLetter(pdf: PDFDocument, row: PackRow, font: PDFFont, bold: PDFFont, evolusi: PDFImage, uitm: PDFImage, mark: PDFImage, jawi: PDFImage[]) {
  const issued = issuedOn(new Date());
  const name = row.full_name?.trim() || "—";
  const address = (row.address ?? "").trim() || "—";
  const petak = row.slot_code ? `${petakCode(row.slot_code)}, ${kolej(row.dorm_name)}` : "Belum ditetapkan";
  const lokasi = row.zone_name ? kolej(row.zone_name) : "Belum ditetapkan";
  const dates = `${slashDate(row.start_date)} – ${slashDate(row.end_date)}`;
  const amount = row.payment_amount ? formatRm(row.payment_amount) : "Belum ditetapkan";
  const bank =
    `(Bayaran Sewaan Ruang hendaklah dibayar ke nombor akaun ${PAYMENT.accountNumber} - ${PAYMENT.bankName} atas nama ${PAYMENT.accountName}).`;

  const page = pdf.addPage([PAGE_W, PAGE_H]);
  const barH = 20;
  page.drawRectangle({ x: 0, y: PAGE_H - barH, width: PAGE_W, height: barH, color: rgb(0, 0, 0) });
  const site = "www.uitm.edu.my";
  const siteSize = 9;
  page.drawText(site, {
    x: (PAGE_W - font.widthOfTextAtSize(site, siteSize)) / 2,
    y: PAGE_H - 14,
    size: siteSize,
    font,
    color: rgb(1, 1, 1),
  });

  const logoH = 52;
  const evolusiW = evolusi.width * (logoH / evolusi.height);
  const uitmW = uitm.width * (logoH / uitm.height);
  const logoGap = 14;
  const logosW = evolusiW + logoGap + uitmW;
  const logosX = (PAGE_W - logosW) / 2;
  const logoY = PAGE_H - barH - 10 - logoH;
  page.drawImage(evolusi, { x: logosX, y: logoY, width: evolusiW, height: logoH });
  page.drawImage(uitm, { x: logosX + evolusiW + logoGap, y: logoY, width: uitmW, height: logoH });

  let y = logoY - 26;
  page.drawText("JAWATANKUASA TEKNIKAL", { x: 48, y, size: 11, font: bold });
  const colonX = 392;
  const valueX = colonX + 12;
  const drawMeta = (label: string, at: number) => {
    page.drawText(label, { x: colonX - font.widthOfTextAtSize(label, 11) - 6, y: at, size: 11, font });
    page.drawText(":", { x: colonX, y: at, size: 11, font });
  };
  drawMeta("Surat kami", y);
  page.drawText(REF, { x: valueX, y, size: 11, font });
  y -= 15;
  page.drawText("SEWA RUANG NIAGA (JKTSRN)", { x: 48, y, size: 11, font: bold });
  drawMeta("Tarikh", y);
  page.drawText(issued.hijri, { x: valueX, y, size: 11, font });
  const month = jawi[issued.monthIndex];
  if (month) {
    const monthH = 13;
    const monthW = month.width * (monthH / month.height);
    page.drawImage(month, {
      x: valueX + font.widthOfTextAtSize(`${issued.hijri} `, 11),
      y: y - 3,
      width: monthW,
      height: monthH,
    });
  }
  y -= 14;
  page.drawText(issued.gregorian, { x: valueX, y, size: 11, font });

  y -= 28;
  page.drawText(name, { x: 48, y, size: 11, font: bold });
  for (const line of address.split(/\r?\n/).map((part) => part.trim()).filter(Boolean)) {
    for (const wrapped of wrap(line, font, 11, 250)) {
      y -= 14;
      page.drawText(wrapped, { x: 48, y, size: 11, font });
    }
  }

  y -= 22;
  page.drawText("Assalamualaikum warahmatullahi wabarakatuh dan Salam Sejahtera", { x: 48, y, size: 11, font });
  y -= 22;
  page.drawText("Tuan/Puan,", { x: 48, y, size: 11, font });
  y -= 20;
  const subject = wrap(
    "PERMOHONAN SURAT TAWARAN BAGI SEWAAN PARKIR KHAS DI UiTM CAWANGAN SELANGOR, KAMPUS DENGKIL",
    bold,
    11,
    500,
  );
  for (const line of subject) {
    page.drawText(line, { x: 48, y, size: 11, font: bold });
    y -= 14;
  }
  y -= 6;
  page.drawText("Dengan hormatnya perkara di atas adalah dirujuk.", { x: 48, y, size: 11, font });
  y -= 18;
  const intro = wrap(
    "2.     Dimaklumkan pihak tuan/puan dibenarkan untuk sewaan parkir berbumbung di UiTM Cawangan Selangor Kampus Dengkil seperti butiran berikut:",
    font,
    11,
    500,
  );
  for (const line of intro) {
    page.drawText(line, { x: 48, y, size: 11, font });
    y -= 14;
  }
  y -= 8;

  const amountLines = [`Jumlah bayaran : ${amount}`, ...wrap(bank, font, 9, 300)];
  const rows: Array<{ label: string; lines: string[]; header?: boolean }> = [
    { label: "Perkara", lines: ["Butiran"], header: true },
    { label: "Nama Pemohon :", lines: wrap(name, font, 10, 300) },
    { label: "No Petak Ditawarkan :", lines: wrap(petak, font, 10, 300) },
    { label: "Lokasi :", lines: wrap(lokasi, font, 10, 300) },
    { label: "Tarikh Sewaan :", lines: [dates] },
    { label: "Kadar Sewaan :", lines: amountLines },
  ];

  const tableX = 48;
  const tableW = 500;
  const labelW = 160;
  for (const item of rows) {
    const height = Math.max(22, item.lines.length * 12 + 10);
    page.drawRectangle({
      x: tableX,
      y: y - height,
      width: tableW,
      height,
      borderWidth: 0.7,
      borderColor: rgb(0, 0, 0),
      color: item.header ? rgb(0.85, 0.85, 0.85) : rgb(1, 1, 1),
    });
    page.drawLine({
      start: { x: tableX + labelW, y },
      end: { x: tableX + labelW, y: y - height },
      thickness: 0.7,
      color: rgb(0, 0, 0),
    });
    const face = item.header ? bold : font;
    page.drawText(item.label, { x: tableX + 6, y: y - 15, size: 10, font: item.header ? bold : bold });
    item.lines.forEach((line, index) => {
      page.drawText(line, { x: tableX + labelW + 6, y: y - 15 - index * 12, size: item.header ? 10 : 9, font: face });
    });
    y -= height;
  }
  drawFooter(page, font, bold, mark);

  const next = pdf.addPage([PAGE_W, PAGE_H]);
  let y2 = PAGE_H - 56;
  next.drawText(`Surat kami : ${REF}`, { x: 48, y: y2, size: 11, font });
  y2 -= 28;
  const terms = wrap(
    "3.     Pihak tuan/puan perlu mematuhi syarat dan peraturan yang telah ditetapkan oleh UiTM. Pihak UiTM berhak mengambil tindakan sewajarnya jika pihak tuan/puan gagal berbuat demikian. Pihak tuan/puan adalah bertanggungjawab memastikan semua panduan dan peraturan UiTM dipatuhi.",
    font,
    11,
    500,
  );
  for (const line of terms) {
    next.drawText(line, { x: 48, y: y2, size: 11, font });
    y2 -= 15;
  }
  y2 -= 10;
  next.drawText("Perhatian dan kerjasama yang diberikan oleh pihak tuan/puan amat dihargai.", { x: 48, y: y2, size: 11, font });
  y2 -= 22;
  next.drawText("Sekian, terima kasih.", { x: 48, y: y2, size: 11, font });
  y2 -= 28;
  next.drawText("USAHA, TAQWA, MULIA", { x: 48, y: y2, size: 11, font: bold });
  y2 -= 16;
  next.drawText('"MALAYSIA MADANI"', { x: 48, y: y2, size: 11, font: bold });
  y2 -= 16;
  next.drawText('"BERKHIDMAT UNTUK NEGARA"', { x: 48, y: y2, size: 11, font: bold });
  y2 -= 28;
  next.drawText("Saya yang menjalankan amanah,", { x: 48, y: y2, size: 11, font });
  y2 -= 64;
  next.drawText("(PROFESOR MADYA IR. DR. AMIRUL ABD RASHID)", { x: 48, y: y2, size: 11, font: bold });
  y2 -= 15;
  next.drawText("Penolong Rektor", { x: 48, y: y2, size: 11, font });
  y2 -= 15;
  next.drawText("UiTM Cawangan Selangor Kampus Dengkil", { x: 48, y: y2, size: 11, font });
  y2 -= 22;
  next.drawText("....disertakan", { x: 48, y: y2, size: 11, font });
  y2 -= 22;
  const copies = [
    "s.k. :    1. Ketua Bahagian Pengurusan Fasiliti",
    "            UiTM Kampus Dengkil",
    "            2. Ketua Pejabat Bendahari",
    "            UiTM Kampus Dengkil",
    "            3. Ketua Pejabat Polis Bantuan",
    "            UiTM Kampus Dengkil",
  ];
  for (const line of copies) {
    next.drawText(line, { x: 48, y: y2, size: 11, font });
    y2 -= 14;
  }
  drawFooter(next, font, bold, mark);
}

async function appendFile(pdf: PDFDocument, font: PDFFont, bold: PDFFont, title: string, mime: string, bytes: Uint8Array) {
  if (mime === "application/pdf") {
    const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const pages = await pdf.copyPages(source, source.getPageIndices());
    if (pages.length === 0) throw new Error("empty");
    pages.forEach((page, index) => {
      const added = pdf.addPage(page);
      if (index === 0) {
        added.drawText(title, { x: 36, y: added.getHeight() - 18, size: 9, font: bold, color: rgb(0.1, 0.1, 0.1) });
      }
    });
    return;
  }
  const page = pdf.addPage([PAGE_W, PAGE_H]);
  page.drawText(title, { x: 48, y: PAGE_H - 36, size: 12, font: bold });
  if (mime === "image/webp") {
    page.drawText("This file is WebP and could not be placed in the PDF.", { x: 48, y: PAGE_H - 64, size: 11, font });
    page.drawText("Open it from the application instead.", { x: 48, y: PAGE_H - 80, size: 11, font });
    return;
  }
  const image = mime === "image/png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
  const maxW = 500;
  const maxH = 740;
  const scale = Math.min(maxW / image.width, maxH / image.height, 1);
  const width = image.width * scale;
  const height = image.height * scale;
  page.drawImage(image, {
    x: (PAGE_W - width) / 2,
    y: (PAGE_H - 56 - height) / 2,
    width,
    height,
  });
}

export async function handleApprovalPack(request: Request, applicationId: string): Promise<Response> {
  try {
    assertRequestIsolation(request);
  } catch (err) {
    if (err instanceof CrossSiteRequestError) return jsonError("Forbidden", 403);
    throw err;
  }
  if (request.method !== "GET") return jsonError("Not found", 404);
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(applicationId)) return jsonError("Application not found", 404);

  const session = await auth.api.getSession({ headers: request.headers });
  const userId = session?.user?.id;
  if (!userId) return jsonError("Unauthorized", 401);

  const sql = await getSql();
  const role = await sql<{ role: string }>`select ensure_user_role(${userId}) as role`;
  if (role[0]?.role !== "admin") return jsonError("Forbidden", 403);

  const rows = await sql<PackRow>`
    select
      a.id,
      a.full_name,
      a.address,
      a.start_date::text as start_date,
      a.end_date::text as end_date,
      a.payment_amount::text as payment_amount,
      a.vehicle_plate,
      z.name as zone_name,
      z.dorm_name,
      s.code as slot_code,
      a.licence_path,
      a.insurance_path,
      a.road_tax_path,
      a.ic_path,
      a.receipt_path
    from applications a
    left join slots s on s.id = a.slot_id
    left join zones z on z.id = s.zone_id
    where a.id = ${applicationId}
  `;
  const row = rows[0];
  if (!row) return jsonError("Application not found", 404);

  const attachments: Array<{ title: string; path: string | null }> = [
    { title: "Lesen memandu", path: row.licence_path },
    { title: "Insurans kenderaan", path: row.insurance_path },
    { title: "Cukai jalan", path: row.road_tax_path },
    { title: "Kad pengenalan", path: row.ic_path },
    { title: "Resit bayaran", path: row.receipt_path },
  ];

  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const evolusi = await pdf.embedPng(logoBytes(evolusiB64));
  const uitm = await pdf.embedPng(logoBytes(uitmB64));
  const mark = await pdf.embedPng(logoBytes(isoHatikuB64));
  const jawi = await Promise.all(JAWI_B64.map((raw) => pdf.embedPng(logoBytes(raw))));
  drawLetter(pdf, row, font, bold, evolusi, uitm, mark, jawi);

  const missing: string[] = [];
  for (const item of attachments) {
    if (!item.path) {
      missing.push(item.title);
      continue;
    }
    const stored = await sql<Stored>`
      select mime, content from storage_objects where path = ${item.path}
    `;
    const file = stored[0];
    if (!file) {
      missing.push(item.title);
      continue;
    }
    try {
      await appendFile(pdf, font, bold, item.title, file.mime, toBytes(file.content));
    } catch {
      missing.push(item.title);
    }
  }
  if (missing.length > 0) {
    const note = pdf.addPage([PAGE_W, PAGE_H]);
    note.drawText("Dokumen yang tidak dapat disertakan", { x: 48, y: PAGE_H - 64, size: 14, font: bold });
    missing.forEach((title, index) => {
      note.drawText(`${index + 1}. ${title}`, { x: 48, y: PAGE_H - 96 - index * 18, size: 12, font });
    });
  }

  const bytes = await pdf.save();
  const plate = (row.vehicle_plate ?? "parkir").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "") || "parkir";
  return new Response(Buffer.from(bytes), {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="surat-tawaran-${plate}.pdf"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
