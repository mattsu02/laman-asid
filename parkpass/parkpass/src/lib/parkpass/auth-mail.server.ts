/**
 * Emails Better Auth asks us to send: password reset and email verification.
 * They go out through the same SMTP setup as the application emails.
 *
 * The link in each email is a secret (it signs the person in or changes their
 * password), so it is only ever logged on a local/preview server with no
 * DATABASE_URL, where there is no real mail to read it from.
 */
import { env } from "@/lib/env.server";
import { sendApplicantMail } from "@/lib/parkpass/mail.server";

type AuthMailUser = { email: string; name?: string | null };

function greeting(user: AuthMailUser): string {
  const name = user.name?.trim();
  return name && name !== user.email ? `Hi ${name},` : "Hi,";
}

async function deliver(kind: string, user: AuthMailUser, subject: string, text: string, url: string) {
  const warning = await sendApplicantMail(user.email, subject, text);
  if (!warning) return;
  if (!env("DATABASE_URL")) {
    console.warn(`[parkpass] ${kind} email not sent (${warning}). Local link for ${user.email}: ${url}`);
    return;
  }
  console.error(`[parkpass] ${kind} email to ${user.email} failed: ${warning}`);
}

export async function sendPasswordResetMail(data: { user: AuthMailUser; url: string }) {
  const text = [
    greeting(data.user),
    "",
    "Someone asked to reset the password for your Laman ASiD account.",
    "Open this link within 1 hour to choose a new password:",
    data.url,
    "",
    "If this wasn't you, ignore this email. Your password stays the same.",
    "",
    "—",
    "",
    "Seseorang meminta untuk menetapkan semula kata laluan akaun Laman ASiD anda.",
    "Buka pautan di atas dalam masa 1 jam untuk memilih kata laluan baharu.",
    "Jika ini bukan anda, abaikan e-mel ini. Kata laluan anda tidak berubah.",
  ].join("\n");
  await deliver("password reset", data.user, "Reset your Laman ASiD password", text, data.url);
}

export async function sendVerificationMail(data: { user: AuthMailUser; url: string }) {
  const text = [
    greeting(data.user),
    "",
    "Please confirm this email address for your Laman ASiD account:",
    data.url,
    "",
    "The link works for 24 hours. If you didn't create a Laman ASiD account, ignore this email.",
    "",
    "—",
    "",
    "Sila sahkan alamat e-mel ini untuk akaun Laman ASiD anda menggunakan pautan di atas.",
    "Pautan sah selama 24 jam. Jika anda tidak membuat akaun Laman ASiD, abaikan e-mel ini.",
  ].join("\n");
  await deliver("verification", data.user, "Confirm your Laman ASiD email", text, data.url);
}
