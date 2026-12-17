// Tab badges: nav_badges() counts only what needs the person, scoped by role,
// and Niaga decisions stay unread until the applicant opens them.
// Applies every migration to an in-memory Postgres (PGLite).
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const dir = new URL("../migrations", import.meta.url).pathname;
const pg = new PGlite();
for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  await pg.exec(readFileSync(`${dir}/${f}`, "utf8"));
}
const q = async (t, p = []) => (await pg.query(t, p)).rows;
const badges = async (u) => (await q(`select * from nav_badges($1)`, [u]))[0];

await q(`insert into "user"(id,name,email,"emailVerified") values
  ('padm','Park admin','p@x.com',true), ('pview','Viewer','v@x.com',true),
  ('u1','Applicant','a@x.com',true), ('u2','Other','b@x.com',true),
  ('nadm','HEP','hep.asasi.uitm@uitm.edu.my',true)`);
await q(`select set_config('app.role_write','1',false)`);
await q(`insert into user_roles(user_id,role) values ('padm','admin'),('pview','viewer'),('u1','applicant'),('u2','applicant'),('nadm','applicant')`);
await q(`select set_config('app.role_write','0',false)`);
assert.equal((await q(`select niaga_bootstrap('nadm') r`))[0].r, "admin");

const b64 = Buffer.from("%PDF-1.4 test").toString("base64");
async function park(id, user, plate) {
  for (const kind of ["licence", "insurance", "road_tax", "ic"]) {
    await q(`select storage_put($3,$1,$3,'application/pdf',$2)`, [`${user}/${kind}/${id}.pdf`, b64, user]);
  }
  const start = new Date(Date.now() + 86400e3 * 2).toISOString().slice(0, 10);
  const end = new Date(Date.now() + 86400e3 * 40).toISOString().slice(0, 10);
  await q(
    `insert into applications(id,user_id,full_name,phone,address,vehicle_plate,vehicle_model,vehicle_color,start_date,end_date,licence_path,insurance_path,road_tax_path,ic_path)
     values ($1,$2,'Ali Bin Abu','012-3456789','Kolej Tualang',$3,'Myvi','Red',$4,$5,$6,$7,$8,$9)`,
    [id, user, plate, start, end, `${user}/licence/${id}.pdf`, `${user}/insurance/${id}.pdf`, `${user}/road_tax/${id}.pdf`, `${user}/ic/${id}.pdf`],
  );
}
const zero = { park_staff: 0, park_mine: 0, niaga_staff: 0, niaga_mine: 0 };
assert.deepEqual(await badges("padm"), zero);

// parking: two pending -> admin sees 2, viewer sees nothing (cannot act)
await park("p1", "u1", "AAA1");
await park("p2", "u2", "BBB2");
assert.equal((await badges("padm")).park_staff, 2);
assert.equal((await badges("pview")).park_staff, 0);
assert.equal((await badges("u1")).park_staff, 0, "applicants never see staff counts");

// accept p1 -> staff 1 left; u1 now owes a receipt
await q(`select admin_update_application('padm','p1','accept','80.00',null,null,null)`);
let b = await badges("padm");
assert.equal(b.park_staff, 1);
assert.equal((await badges("u1")).park_mine, 1);
assert.equal((await badges("u2")).park_mine, 0);

// u1 sends a receipt -> their badge clears, staff gets a receipt to confirm
await q(`select storage_put('u1','u1/receipt/r.pdf','u1','application/pdf',$1)`, [b64]);
await q(`select submit_payment_receipt('u1','p1','u1/receipt/r.pdf')`);
assert.equal((await badges("u1")).park_mine, 0);
assert.equal((await badges("padm")).park_staff, 2, "pending p2 + receipt on p1");
await q(`select admin_update_application('padm','p1','mark_paid',null,null,null,null)`);
await q(`select admin_update_application('padm','p2','reject',null,null,null,'Wrong plate')`);
assert.equal((await badges("padm")).park_staff, 0);

// niaga: pending -> niaga admin sees it, parking admin does not
await q(`select storage_put('u1','niaga/u1/receipt/r.pdf','u1','application/pdf',$1)`, [b64]);
await q(`select storage_put('u1','niaga/u1/typhoid/t.pdf','u1','application/pdf',$1)`, [b64]);
await q(
  `insert into niaga_applications(id,user_id,applicant_name,ic_number,business_name,business_reg_no,business_type,operating_hours,phone_personal,email,business_address,preferred_floor,start_date,end_date,workers,sales_items,receipt_path)
   values ('n1','u1','A','900101-01-1234','Biz','SSM1','Makanan & Minuman','8am-6pm','012','a@x.com','Addr',2,niaga_today()+1,niaga_today()+10,
   '[{"name":"W","ic":"1","phone":"1","typhoidPath":"niaga/u1/typhoid/t.pdf"}]'::jsonb,'[{"item":"Kopi","quantity":"1","price":"5"}]'::jsonb,'niaga/u1/receipt/r.pdf')`,
);
assert.equal((await q(`select status, applicant_seen_at from niaga_applications where id='n1'`))[0].status, "pending");
assert.equal((await badges("nadm")).niaga_staff, 1);
assert.equal((await badges("padm")).niaga_staff, 0);
assert.equal((await badges("u1")).niaga_mine, 0, "nothing to read while pending");

// decision -> unread for the applicant until they open it
await q(`select niaga_decide('nadm','n1','approve','L2-15','')`);
assert.equal((await badges("nadm")).niaga_staff, 0);
assert.equal((await badges("u1")).niaga_mine, 1);
assert.equal((await q(`select niaga_mark_seen('u2') n`))[0].n, 0, "others cannot clear it");
assert.equal((await badges("u1")).niaga_mine, 1);
assert.equal((await q(`select niaga_mark_seen('u1') n`))[0].n, 1);
assert.equal((await badges("u1")).niaga_mine, 0);
assert.equal((await q(`select niaga_mark_seen('u1') n`))[0].n, 0, "second open changes nothing");

// reopened and decided again later -> unread again
await q(`select niaga_decide('nadm','n1','reopen',null,'')`);
assert.equal((await badges("u1")).niaga_mine, 0);
await new Promise((r) => setTimeout(r, 20));
await q(`select niaga_decide('nadm','n1','reject',null,'Lot taken for an event')`);
assert.equal((await badges("u1")).niaga_mine, 1);

// a row imported already decided (the old system) counts as seen
await q(`select set_config('app.niaga_write','1',false)`);
await q(
  `insert into niaga_applications(id,ref_no,user_id,applicant_name,ic_number,business_name,business_reg_no,business_type,operating_hours,phone_personal,email,business_address,start_date,end_date,status,decided_at)
   values ('old1','ASID-2025-0007','u2','B','900101-01-1234','Old biz','SSM2','Makanan & Minuman','8am-6pm','012','b@x.com','Addr','2025-01-01','2025-01-31','approved','2025-01-01')`,
);
await q(`select set_config('app.niaga_write','0',false)`);
assert.equal((await badges("u2")).niaga_mine, 0);
// direct writes to the seen column stay blocked
await assert.rejects(q(`update niaga_applications set applicant_seen_at = null where id='n1'`), /only be changed/);
console.log("nav-badges: all checks passed");
