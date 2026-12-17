import nodemailer from "nodemailer";
import { env } from "@/lib/env.server";
import { formatDate, formatRm } from "@/lib/parkpass/format";
import { PAYMENT } from "@/lib/parkpass/payment";

const BANK = [
  `Bank: ${PAYMENT.bankName}`,
  `Account name: ${PAYMENT.accountName}`,
  `Account number: ${PAYMENT.accountNumber}`,
].join("\n");

export type MailApplication = {
  email: string | null;
  fullName: string | null;
  vehiclePlate: string | null;
  startDate: string | null;
  endDate: string | null;
  paymentAmount: string | null;
  paymentStatus: string | null;
  zoneName: string | null;
  slotCode: string | null;
  /** Staff's reason, sent with a rejection. */
  rejectReason?: string | null;
};

export async function sendApplicantMail(
  to: string,
  subject: string,
  text: string,
  attachment?: { filename: string; content: Buffer; contentType: string },
): Promise<string | null> {
  const user = env("SMTP_USER");
  const pass = env("SMTP_PASS");
  if (!user || !pass) return "Email is not configured. Add SMTP_USER and SMTP_PASS on Vercel, then redeploy.";
  if (!to.trim()) return "This applicant has no email address.";
  try {
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user, pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    await transport.sendMail({
      from: `Laman ASiD <${user}>`,
      to,
      subject,
      text,
      attachments: attachment
        ? [{ filename: attachment.filename, content: attachment.content, contentType: attachment.contentType }]
        : undefined,
    });
    return null;
  } catch (err) {
    const detail = err instanceof Error ? err.message : "";
    console.error("applicant mail failed", detail);
    if (/535|invalid login|username and password|badcredentials/i.test(detail)) {
      return "Gmail refused the login. Check the app password in Vercel, then redeploy.";
    }
    return "The update was saved, but the email could not be sent.";
  }
}

function who(row: MailApplication): string {
  const name = row.fullName?.trim() || "Applicant";
  const plate = row.vehiclePlate?.trim();
  const from = formatDate(row.startDate);
  const to = formatDate(row.endDate);
  return `${name}${plate ? `, plate ${plate}` : ""}. Rental ${from} to ${to}.`;
}

function bayLine(row: MailApplication): string {
  if (row.paymentStatus === "paid" && row.slotCode) {
    return `Bay: ${row.zoneName ? `${row.zoneName} · ` : ""}${row.slotCode}`;
  }
  return "";
}

export function mailForReview(action: "accept" | "reject" | "mark_paid", row: MailApplication): { subject: string; text: string } | null {
  const site = env("BETTER_AUTH_URL");
  const link = site ? `\n\nOpen My applications: ${site.replace(/\/$/, "")}/applications` : "";
  if (action === "accept") {
    return {
      subject: "Parking application accepted",
      text: [
        "Your parking application has been accepted.",
        who(row),
        "",
        `Amount to pay: ${formatRm(row.paymentAmount)}`,
        "Transfer it to this account, then upload the receipt on My applications:",
        BANK,
        "",
        "The bay stays hidden until the payment is confirmed.",
        "The approval letter is not issued until that payment is confirmed.",
        link,
      ].join("\n"),
    };
  }
  if (action === "reject") {
    return {
      subject: "Parking application not accepted",
      text: [
        "Your parking application was not accepted.",
        who(row),
        "",
        ...(row.rejectReason?.trim() ? ["Reason from staff:", row.rejectReason.trim(), ""] : []),
        "You can submit a new application from the Laman ASiD site.",
        link,
      ].join("\n"),
    };
  }
  const bay = row.slotCode ? `${row.zoneName ? `${row.zoneName} · ` : ""}${row.slotCode}` : "Not assigned yet";
  return {
    subject: "Parking payment confirmed",
    text: [
      "Staff have confirmed your parking payment.",
      who(row),
      "",
      `Bay: ${bay}`,
      "The approval letter is now available on My applications.",
      link,
    ].join("\n"),
  };
}

export function letterMail(row: MailApplication): { subject: string; text: string } {
  const site = env("BETTER_AUTH_URL");
  const link = site ? `\n\nOpen My applications: ${site.replace(/\/$/, "")}/applications` : "";
  const bay = row.slotCode ? `${row.zoneName ? `${row.zoneName} · ` : ""}${row.slotCode}` : "";
  return {
    subject: "Your parking approval letter",
    text: [
      "Your parking approval letter is attached to this email.",
      who(row),
      bay,
      link,
    ].filter(Boolean).join("\n"),
  };
}

export function endingNoticeMail(row: MailApplication): { subject: string; text: string } {
  const site = env("BETTER_AUTH_URL");
  const link = site ? `\n\nOpen My applications: ${site.replace(/\/$/, "")}/applications` : "";
  const bay = bayLine(row);
  return {
    subject: "Parking permit ending soon",
    text: [
      `Your parking permit ends on ${formatDate(row.endDate)}.`,
      who(row),
      bay,
      link,
    ].filter(Boolean).join("\n"),
  };
}
