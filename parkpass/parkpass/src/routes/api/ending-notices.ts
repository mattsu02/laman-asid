import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { env } from "@/lib/env.server";
import { endingNoticeMail, sendApplicantMail, type MailApplication } from "@/lib/parkpass/mail.server";

export const Route = createFileRoute("/api/ending-notices")({
  server: {
    handlers: {
      GET: ({ request }) => sendEndingNotices(request),
    },
  },
});

async function sendEndingNotices(request: Request): Promise<Response> {
  const secret = env("CRON_SECRET");
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const sql = await getSql();
  await sql`select expire_permits()`;
  await sql`select purge_old_application_data()`;
  await sql`select niaga_purge_orphan_files()`;
  const due = await sql<{
    id: string;
    email: string | null;
    full_name: string | null;
    vehicle_plate: string | null;
    start_date: string | null;
    end_date: string | null;
    payment_amount: string | null;
    payment_status: string | null;
    zone_name: string | null;
    slot_code: string | null;
  }>`
    select
      a.id,
      u.email,
      a.full_name,
      a.vehicle_plate,
      a.start_date::text as start_date,
      a.end_date::text as end_date,
      a.payment_amount::text as payment_amount,
      a.payment_status,
      z.name as zone_name,
      s.code as slot_code
    from applications a
    join "user" u on u.id = a.user_id
    left join slots s on s.id = a.slot_id
    left join zones z on z.id = s.zone_id
    where a.status = 'accepted'
      and a.ending_notice_sent = false
      and a.end_date >= (timezone('Asia/Kuala_Lumpur', now()))::date
      and a.end_date <= (timezone('Asia/Kuala_Lumpur', now()))::date + 7
  `;
  let sent = 0;
  for (const row of due) {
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
    };
    const message = endingNoticeMail(mailRow);
    const warning = await sendApplicantMail(row.email ?? "", message.subject, message.text);
    if (warning) continue;
    await sql`update applications set ending_notice_sent = true where id = ${row.id} and ending_notice_sent = false`;
    sent += 1;
  }
  return Response.json({ due: due.length, sent });
}
