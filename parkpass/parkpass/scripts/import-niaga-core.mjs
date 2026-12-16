/**
 * The import itself, shared by scripts/import-niaga.mjs (node-postgres) and its
 * test (PGLite). `client.query(text, params)` must resolve to { rowCount }.
 */
export function parseState(text) {
  let parsed = JSON.parse(text);
  if (typeof parsed?.stateJson === "string") parsed = JSON.parse(parsed.stateJson);
  const state = parsed?.state ?? parsed;
  if (!state || !Array.isArray(state.lots) || !Array.isArray(state.applications)) {
    throw new Error(
      "This does not look like a Sistem Ruang Niaga backup (no lots or applications).",
    );
  }
  return state;
}

const str = (v, max = 300) =>
  typeof v === "string" ? v.trim().slice(0, max) : v == null ? "" : String(v).slice(0, max);
const isoDate = (v) => {
  const s = str(v, 40);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};
const floorNo = (v) => (/2/.test(String(v ?? "")) ? 2 : /1/.test(String(v ?? "")) ? 1 : null);
const status = (v) => {
  const s = String(v ?? "").toUpperCase();
  return s === "APPROVED" ? "approved" : s === "REJECTED" ? "rejected" : "pending";
};
const lotId = (v) => (/^L[12]-\d{2}$/.test(String(v ?? "")) ? String(v) : null);

export function mapApplication(app) {
  const start = isoDate(app.startDate);
  const end = isoDate(app.endDate) ?? start;
  if (!start || !end) return { skip: "no dates" };
  const email = str(app.email, 160).toLowerCase();
  return {
    id: `old-${str(app.id, 60) || str(app.refNo, 60)}`,
    ref_no: str(app.refNo, 40) || `ASID-OLD-${str(app.id, 30)}`,
    claim_email: email || null,
    applicant_name: str(app.applicantName, 120) || "-",
    ic_number: str(app.icNumber, 20) || "-",
    business_name: str(app.businessName, 160) || "-",
    business_reg_no: str(app.businessRegNo, 60) || "-",
    business_type: str(app.businessType, 80) || "Lain-lain Peruncitan",
    operating_hours: str(app.operatingHours, 60) || "-",
    phone_personal: str(app.phonePersonal, 30) || "-",
    phone_office: /^tiada$/i.test(str(app.phoneOffice)) ? null : str(app.phoneOffice, 30) || null,
    email: email || "-",
    business_address: str(app.businessAddress, 300) || "-",
    preferred_floor: floorNo(app.preferredFloor),
    start_date: start,
    end_date: end < start ? start : end,
    workers: (app.workers ?? []).slice(0, 20).map((w) => ({
      name: str(w?.name, 120),
      ic: str(w?.ic, 20),
      phone: str(w?.phone, 30),
      typhoidPath: null,
    })),
    vehicles: (app.vehicles ?? []).slice(0, 10).map((v) => ({
      plate: str(v?.plate, 20).toUpperCase(),
      model: str(v?.vehicleModel ?? v?.model, 80),
      driverName: str(v?.driverName, 120),
      driverIc: str(v?.driverIc, 20),
      phone: str(v?.phone, 30),
    })),
    sales_items: (app.salesItems ?? []).slice(0, 60).map((s) => ({
      item: str(s?.item, 120),
      quantity: str(s?.quantity, 40),
      price: str(s?.price, 12),
      notes: str(s?.notes, 120),
    })),
    status: status(app.status),
    lot_id: status(app.status) === "approved" ? lotId(app.assignedLotId) : null,
    daily_rate: Number.isFinite(Number(app.dailyRate))
      ? Math.min(10000, Math.max(0, Number(app.dailyRate)))
      : 15,
    lot_count: Math.min(10, Math.max(1, Number.parseInt(app.lotCount, 10) || 1)),
    admin_remarks: str(app.adminRemarks, 600) || null,
    letter_ref_no: str(app.letterRefNo, 60) || null,
    letter_date_masihi: str(app.dateMasihi, 60) || null,
    letter_date_hijri: str(app.dateHijriah, 60) || null,
    venue_text: str(app.venueDisplay, 160) || null,
    submitted_at: isoDate(app.submittedAt) ?? start,
  };
}

export async function runImport(client, state) {
  const report = { applications: 0, skipped: [], lots: 0, types: 0, staff: 0 };
  await client.query("select niaga_import_begin()");

  for (const name of state.businessTypes ?? []) {
    const clean = str(name, 80);
    if (clean.length < 2) continue;
    const r = await client.query(
      "insert into niaga_business_types (name, sort_order) values ($1, 500) on conflict (name) do nothing",
      [clean],
    );
    report.types += r.rowCount;
  }

  for (const email of state.adminEmails ?? state.admins ?? []) {
    const clean = str(typeof email === "string" ? email : email?.email, 160).toLowerCase();
    if (!clean.includes("@")) continue;
    const r = await client.query(
      "insert into niaga_staff_invites (email, role) values ($1, 'admin') on conflict (email) do nothing",
      [clean],
    );
    report.staff += r.rowCount;
  }

  const ids = new Map();
  for (const app of state.applications) {
    const row = mapApplication(app);
    if (row.skip) {
      report.skipped.push(`${app.refNo ?? app.id}: ${row.skip}`);
      continue;
    }
    ids.set(String(app.id), row.id);
    const r = await client.query(
      `insert into niaga_applications (
        id, ref_no, user_id, claim_email, applicant_name, ic_number, business_name, business_reg_no,
        business_type, operating_hours, phone_personal, phone_office, email, business_address,
        preferred_floor, start_date, end_date, workers, vehicles, sales_items, receipt_path, document_paths,
        status, lot_id, daily_rate, lot_count, admin_remarks, letter_ref_no, letter_date_masihi,
        letter_date_hijri, venue_text, decided_at, submitted_at
      ) values (
        $1, $2, null, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
        $17::jsonb, $18::jsonb, $19::jsonb, null, '[]'::jsonb, $20, null, $21, $22, $23, $24, $25, $26, $27,
        case when $20 = 'pending' then null else $28::timestamptz end, $28::timestamptz
      ) on conflict do nothing`,
      [
        row.id,
        row.ref_no,
        row.claim_email,
        row.applicant_name,
        row.ic_number,
        row.business_name,
        row.business_reg_no,
        row.business_type,
        row.operating_hours,
        row.phone_personal,
        row.phone_office,
        row.email,
        row.business_address,
        row.preferred_floor,
        row.start_date,
        row.end_date,
        JSON.stringify(row.workers),
        JSON.stringify(row.vehicles),
        JSON.stringify(row.sales_items),
        row.status,
        row.daily_rate,
        row.lot_count,
        row.admin_remarks,
        row.letter_ref_no,
        row.letter_date_masihi,
        row.letter_date_hijri,
        row.venue_text,
        row.submitted_at,
      ],
    );
    if (r.rowCount) {
      report.applications += 1;
      // The insert trigger logged "submitted" with today's date; use the real one.
      await client.query(
        "update niaga_events set created_at = $2::timestamptz where application_id = $1 and action = 'submitted'",
        [row.id, row.submitted_at],
      );
      if (row.status !== "pending") {
        await client.query(
          "insert into niaga_events (application_id, action, detail) values ($1, $2, $3)",
          [row.id, row.status, row.status === "rejected" ? row.admin_remarks : null],
        );
      }
    }
  }

  for (const lot of state.lots) {
    const id = lotId(lot.id);
    if (!id) continue;
    const s = String(lot.status ?? "").toUpperCase();
    const appId = lot.applicationId ? (ids.get(String(lot.applicationId)) ?? null) : null;
    if (s === "RESERVED") {
      await client.query(
        `update niaga_lots set status = 'reserved', application_id = null, reserve_label = $2,
           reserve_until = $3, reserve_note = $4, updated_at = now()
         where id = $1 and status = 'empty'`,
        [
          id,
          str(lot.reservationLabel, 80) || "Tempahan",
          isoDate(lot.reservationUntil),
          str(lot.reservationNote, 300) || null,
        ],
      );
    } else if (s === "OCCUPIED" && appId) {
      await client.query(
        "update niaga_lots set status = 'occupied', application_id = $2, updated_at = now() where id = $1 and status = 'empty'",
        [id, appId],
      );
      await client.query(
        "update niaga_applications set lot_id = $2 where id = $1 and status = 'approved'",
        [appId, id],
      );
    } else if (s === "OCCUPIED") {
      await client.query(
        `update niaga_lots set status = 'occupied', application_id = null, claim_label = $2, claim_note = $3,
           updated_at = now() where id = $1 and status = 'empty'`,
        [id, str(lot.manualClaimLabel, 80) || "Diguna", str(lot.manualClaimNote, 300) || null],
      );
    } else {
      continue;
    }
    report.lots += 1;
  }

  // New references continue after the highest imported ones.
  await client.query(`
    select setval('niaga_ref_seq', greatest(
      (select coalesce(max((regexp_match(ref_no, '-(\\d+)$'))[1]::bigint), 0) from niaga_applications),
      1000))`);
  await client.query(`
    select setval('niaga_letter_seq', greatest(
      (select coalesce(max((regexp_match(letter_ref_no, '/(\\d+)\\)$'))[1]::bigint), 0) from niaga_applications),
      1))`);

  return report;
}
