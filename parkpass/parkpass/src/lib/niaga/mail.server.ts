import { env } from "@/lib/env.server";
import type { NiagaApplication } from "./api";
import { formatMalayDateRange } from "./dates";

/** Decision emails, in Malay first then English, as campus notices usually are. */
export function decisionMail(app: NiagaApplication): { subject: string; text: string } {
  const site = env("BETTER_AUTH_URL")?.replace(/\/$/, "");
  const link = site ? `${site}/niaga/${app.id}` : "";
  const dates = formatMalayDateRange(app.startDate, app.endDate);
  if (app.status === "approved") {
    const lot = app.lot
      ? `Lot ${app.lot.number}, Tingkat ${app.lot.floor}`
      : "Lot akan dimaklumkan";
    return {
      subject: `Permohonan ruang niaga diluluskan (${app.refNo})`,
      text: [
        `Permohonan ${app.businessName} (${app.refNo}) telah DILULUSKAN oleh JKTSRN.`,
        `Tapak: ${lot}`,
        `Tarikh: ${dates}`,
        app.adminRemarks ? `Catatan: ${app.adminRemarks}` : "",
        link ? `Surat kelulusan dan butiran: ${link}` : "",
        "",
        `Your trading lot application ${app.refNo} for ${app.businessName} was APPROVED.`,
        `Lot: ${app.lot ? `Lot ${app.lot.number}, Level ${app.lot.floor}` : "to be confirmed"}.`,
        link ? `Approval letter and details: ${link}` : "",
      ]
        .filter((line) => line !== null)
        .join("\n")
        .replace(/\n{3,}/g, "\n\n"),
    };
  }
  return {
    subject: `Keputusan permohonan ruang niaga (${app.refNo})`,
    text: [
      `Harap maaf, permohonan ${app.businessName} (${app.refNo}) tidak diluluskan.`,
      app.adminRemarks ? `Sebab: ${app.adminRemarks}` : "",
      "Anda boleh membuat permohonan baharu selepas membetulkan perkara di atas.",
      link ? `Butiran: ${link}` : "",
      "",
      `Your trading lot application ${app.refNo} for ${app.businessName} was not approved.`,
      app.adminRemarks ? `Reason: ${app.adminRemarks}` : "",
      "You can send a new application once that is fixed.",
    ]
      .join("\n")
      .replace(/\n{3,}/g, "\n\n"),
  };
}
