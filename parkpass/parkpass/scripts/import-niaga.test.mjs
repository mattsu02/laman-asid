// The old Sistem Ruang Niaga backup imports cleanly, links to the owner on
// sign-in, keeps lots in step, and can be run twice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { parseState, runImport } from "./import-niaga-core.mjs";

const backup = {
  exportedAt: "2026-04-10T02:00:00.000Z",
  schemaKey: "asid_ruang_niaga_state_v3",
  state: {
    businessTypes: ["Makanan & Minuman", "Kraftangan Tempatan"],
    adminEmails: ["hep.asasi.uitm@uitm.edu.my", "jktsrn.baru@uitm.edu.my"],
    lots: [
      {
        id: "L2-15",
        number: "15",
        floor: "Tingkat 2",
        status: "OCCUPIED",
        applicationId: "APP-1001",
      },
      {
        id: "L2-18",
        number: "18",
        floor: "Tingkat 2",
        status: "RESERVED",
        reservationLabel: "Hari Keusahawanan",
        reservationUntil: "2026-04-17",
        reservationNote: "Kelab Usahawan",
      },
      {
        id: "L1-04",
        number: "04",
        floor: "Tingkat 1",
        status: "OCCUPIED",
        applicationId: null,
        manualClaimLabel: "Urusetia JKTSRN",
        manualClaimNote: "Kaunter maklumat",
      },
      { id: "L1-01", number: "01", floor: "Tingkat 1", status: "EMPTY", applicationId: null },
    ],
    applications: [
      {
        id: "APP-1001",
        refNo: "ASID-2026-1001",
        letterRefNo: "100-UiTMSEL(JKTSRN.1/7)",
        dateMasihi: "28 Mac 2026",
        dateHijriah: "9 Syawal 1447H",
        applicantName: "Ahmad Faizal bin Roslan",
        icNumber: "880101-10-5555",
        businessName: "Faizal Kopi & Pastri Enterprise",
        businessRegNo: "202201012345",
        businessType: "Makanan & Minuman",
        operatingHours: "8.00 AM - 6.00 PM",
        phonePersonal: "012-8242150",
        phoneOffice: "Tiada",
        email: "Faizal.Kopi@Gmail.com",
        businessAddress: "No. 14, Jalan Dengkil Jaya 3",
        preferredFloor: "Tingkat 2",
        startDate: "2026-04-01",
        endDate: "2026-04-30",
        workers: [
          {
            name: "Muhammad Hafiz",
            ic: "980411-10-5321",
            phone: "013-7741290",
            typhoidFile: { id: null, name: "t.pdf" },
          },
        ],
        vehicles: [
          {
            plate: "vka 4821",
            vehicleModel: "Perodua Bezza",
            driverName: "Ahmad Faizal",
            driverIc: "880101-10-5555",
            phone: "012-8242150",
            duration: "1 bulan",
          },
        ],
        salesItems: [{ item: "Kopi O", quantity: "1 cawan", price: "2.50", notes: "" }],
        paymentReceipt: { id: null, name: "r.pdf" },
        status: "APPROVED",
        assignedLotId: "L2-15",
        venueDisplay: "Lot 15 (Tingkat 2)",
        dailyRate: 15,
        lotCount: 1,
        adminRemarks: "Diluluskan.",
        submittedAt: "2026-03-25",
      },
      {
        id: "APP-1004",
        refNo: "ASID-2026-1004",
        applicantName: "Siti",
        icNumber: "1",
        businessName: "Roti Bakar",
        businessRegNo: "R",
        businessType: "Makanan & Minuman",
        operatingHours: "9-5",
        phonePersonal: "1",
        email: "siti@x.com",
        businessAddress: "A",
        preferredFloor: "Tingkat 1",
        startDate: "2026-05-01",
        endDate: "2026-05-03",
        status: "PENDING",
        submittedAt: "2026-04-02",
      },
      { id: "APP-BAD", refNo: "ASID-2026-0999", status: "PENDING" },
    ],
  },
};

async function freshDb() {
  const pg = new PGlite();
  const dir = new URL("../migrations", import.meta.url).pathname;
  for (const f of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await pg.exec(readFileSync(`${dir}/${f}`, "utf8"));
  }
  return pg;
}

async function importOnce(pg, state) {
  return pg.transaction(async (tx) => {
    const client = {
      query: async (text, params) => ({
        rowCount: (await tx.query(text, params)).affectedRows ?? 0,
      }),
    };
    return runImport(client, state);
  });
}

test("old backup imports into Laman ASiD", async () => {
  const pg = await freshDb();
  const state = parseState(JSON.stringify(backup));
  const report = await importOnce(pg, state);
  assert.equal(report.applications, 2);
  assert.equal(report.skipped.length, 1);
  assert.equal(report.lots, 3);
  assert.equal(report.types, 1);
  assert.equal(report.staff, 1);

  const q = async (t, p = []) => (await pg.query(t, p)).rows;
  const [app] = await q(`select * from niaga_applications where ref_no = 'ASID-2026-1001'`);
  assert.equal(app.status, "approved");
  assert.equal(app.lot_id, "L2-15");
  assert.equal(app.claim_email, "faizal.kopi@gmail.com");
  assert.equal(app.phone_office, null);
  assert.equal(app.vehicles[0].plate, "VKA 4821");
  assert.equal(app.workers[0].typhoidPath, null);
  const lots = Object.fromEntries(
    (await q(`select id, status, application_id, reserve_label, claim_label from niaga_lots`)).map(
      (l) => [l.id, l],
    ),
  );
  assert.equal(lots["L2-15"].application_id, app.id);
  assert.equal(lots["L2-18"].status, "reserved");
  assert.equal(lots["L1-04"].claim_label, "Urusetia JKTSRN");
  assert.equal(lots["L1-01"].status, "empty");

  // New references carry on after the imported ones.
  await q(
    `insert into "user"(id,name,email,"emailVerified") values ('u9','Faizal','faizal.kopi@gmail.com',true)`,
  );
  assert.equal((await q(`select niaga_bootstrap('u9') r`))[0].r, "none");
  assert.equal(
    (await q(`select count(*)::int n from niaga_applications where user_id = 'u9'`))[0].n,
    1,
  );
  assert.equal(Number((await q(`select last_value from niaga_ref_seq`))[0].last_value), 1004);
  assert.equal(Number((await q(`select last_value from niaga_letter_seq`))[0].last_value), 7);

  // Running it again adds nothing.
  const again = await importOnce(pg, state);
  assert.equal(again.applications, 0);
  assert.equal((await q(`select count(*)::int n from niaga_applications`))[0].n, 2);
  await pg.close();
});
