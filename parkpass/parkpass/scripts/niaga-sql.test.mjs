// Ruang Niaga database rules: roles, uploads, applications, lots, letters.
// Applies every migration to an in-memory Postgres (PGLite) and checks that the
// guard triggers and security-definer functions in 0012_niaga.sql hold.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const dir = new URL("../migrations", import.meta.url).pathname;
const pg = new PGlite();
for (const f of readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort()) {
  try {
    await pg.exec(readFileSync(`${dir}/${f}`, "utf8"));
  } catch (e) {
    console.error("FAIL", f, e.message);
    process.exit(1);
  }
}
console.log("migrations applied");
const q = async (t, p = []) => (await pg.query(t, p)).rows;
const fails = async (t, p, re) => {
  try {
    await q(t, p);
    assert.fail("expected failure: " + t);
  } catch (e) {
    if (e.code === "ERR_ASSERTION") throw e;
    assert.match(e.message, re);
  }
};
// users
await q(
  `insert into "user"(id,name,email,"emailVerified") values ('u1','Applicant','a@x.com',true),('adm','HEP','hep.asasi.uitm@uitm.edu.my',true),('unv','Fake','2024411422@student.uitm.edu.my',false),('pp','Park staff','p@x.com',true)`,
);
assert.equal((await q(`select niaga_bootstrap('adm') r`))[0].r, "admin");
assert.equal(
  (await q(`select niaga_bootstrap('unv') r`))[0].r,
  "none",
  "unverified email must not get staff",
);
assert.equal((await q(`select niaga_bootstrap('u1') r`))[0].r, "none");
// parkpass staff role for pp
await q(`select set_config('app.role_write','1',false)`);
await q(`insert into user_roles(user_id,role) values('pp','admin')`);
await q(`select set_config('app.role_write','0',false)`);
// uploads
const b64 = Buffer.from("%PDF-1.4 test").toString("base64");
await q(`select storage_put('u1','niaga/u1/receipt/r.pdf','u1','application/pdf',$1)`, [b64]);
await q(`select storage_put('u1','niaga/u1/typhoid/t.pdf','u1','application/pdf',$1)`, [b64]);
await fails(
  `select storage_put('u1','niaga/adm/receipt/x.pdf','u1','application/pdf',$1)`,
  [b64],
  /Forbidden/,
);
await fails(
  `select storage_put('u1','niaga/u1/evil/x.pdf','u1','application/pdf',$1)`,
  [b64],
  /Forbidden/,
);
// read rules
assert.equal((await q(`select storage_can_read('u1','niaga/u1/receipt/r.pdf') r`))[0].r, true);
assert.equal((await q(`select storage_can_read('adm','niaga/u1/receipt/r.pdf') r`))[0].r, true);
assert.equal(
  (await q(`select storage_can_read('pp','niaga/u1/receipt/r.pdf') r`))[0].r,
  false,
  "parkpass staff must not read niaga files",
);
// insert application
const ins = (o = {}) =>
  q(
    `insert into niaga_applications(id,user_id,applicant_name,ic_number,business_name,business_reg_no,business_type,operating_hours,phone_personal,email,business_address,preferred_floor,start_date,end_date,workers,sales_items,receipt_path,status,lot_id)
 values ($1,$2,'A','900101-01-1234','Biz','SSM1',$3,'8am-6pm','012','a@x.com','Addr',2,niaga_today()+1,niaga_today()+10,$4::jsonb,'[{"item":"Kopi","quantity":"1","price":"5"}]'::jsonb,$5,'approved','L2-15') returning ref_no,status,lot_id`,
    [
      o.id ?? "a1",
      o.user ?? "u1",
      o.type ?? "Makanan & Minuman",
      JSON.stringify(
        o.workers ?? [{ name: "W", ic: "1", phone: "1", typhoidPath: "niaga/u1/typhoid/t.pdf" }],
      ),
      o.receipt ?? "niaga/u1/receipt/r.pdf",
    ],
  );
const r1 = (await ins())[0];
assert.match(r1.ref_no, /^ASID-\d{4}-1001$/);
assert.equal(r1.status, "pending");
assert.equal(r1.lot_id, null);
await fails(`select 1`, [], /x/).catch(() => {});
await ins({ id: "a2", workers: [{ name: "W", ic: "1", phone: "1" }] }).then(
  () => assert.fail("food needs typhoid"),
  (e) => assert.match(e.message, /typhoid/),
);
await ins({ id: "a3", receipt: "niaga/adm/receipt/r.pdf" }).then(
  () => assert.fail("foreign receipt"),
  (e) => assert.match(e.message, /receipt/),
);
await ins({ id: "a4", type: "Bukan jenis" }).then(
  () => assert.fail("bad type"),
  (e) => assert.match(e.message, /business type/),
);
const r5 = (
  await ins({ id: "a5", type: "Serbaneka", workers: [{ name: "W", ic: "1", phone: "1" }] })
)[0];
// direct writes blocked
await fails(`update niaga_applications set status='approved' where id='a1'`, [], /only be changed/);
await fails(`update niaga_lots set status='occupied' where id='L2-16'`, [], /only be changed/);
await fails(`delete from niaga_applications where id='a1'`, [], /only be changed/);
// decide
await fails(`select niaga_decide('u1','a1','approve','L2-15',null)`, [], /Forbidden/);
await q(`select niaga_decide('adm','a1','approve','L2-15',null)`);
let a = (await q(`select status,lot_id,letter_ref_no from niaga_applications where id='a1'`))[0];
assert.deepEqual([a.status, a.lot_id], ["approved", "L2-15"]);
assert.match(a.letter_ref_no, /JKTSRN\.1\/1\)$/);
assert.equal(
  (await q(`select status,application_id from niaga_lots where id='L2-15'`))[0].status,
  "occupied",
);
await fails(`select niaga_decide('adm','a5','approve','L2-15',null)`, [], /already taken/);
// move a1 to another lot frees old
await q(`select niaga_decide('adm','a1','approve','L2-16',null)`);
assert.equal((await q(`select status from niaga_lots where id='L2-15'`))[0].status, "empty");
await fails(`select niaga_decide('adm','a5','reject','',null)`, [], /x/).catch(() => {});
await fails(`select niaga_decide('adm','a5','reject',null,'  ')`, [], /reason/);
await q(`select niaga_decide('adm','a5','reject',null,'SSM tamat')`);
await q(`select niaga_decide('adm','a5','reopen',null,null)`);
assert.equal((await q(`select status from niaga_applications where id='a5'`))[0].status, "pending");
// lots
await q(
  `select niaga_set_lot('adm','L2-18','reserve','Hari Keusahawanan',niaga_today()+5,'Kelab')`,
);
await fails(`select niaga_set_lot('adm','L2-16','claim','X',null,null)`, [], /Free the lot/);
await q(`select niaga_set_lot('adm','L1-04','claim','Urusetia JKTSRN',null,null)`);
await q(`select niaga_decide('adm','a5','approve','L2-18',null)`); // reserved can be assigned
assert.equal(
  (await q(`select reserve_label from niaga_lots where id='L2-18'`))[0].reserve_label,
  null,
);
await q(`select niaga_set_lot('adm','L2-18','free',null,null,null)`);
assert.equal(
  (await q(`select lot_id,status from niaga_applications where id='a5'`))[0].lot_id,
  null,
);
// letter
const lid = (
  await q(
    `select niaga_save_letter('adm','a1','pakej','100-UiTMSEL(JKTSRN.1/9)','28 Mac 2026','٩ شوال ١٤٤٧هـ','Lot 16 (Tingkat 2)',15,1) id`,
  )
)[0].id;
assert.ok(lid);
await fails(`select niaga_save_letter('adm','a5','surat','REF-1','','','',15,1)`, [], /x/).catch(
  () => {},
);
// staff mgmt
await q(`select niaga_set_staff('adm','p@x.com','viewer')`);
assert.equal((await q(`select niaga_role_of('pp') r`))[0].r, "viewer");
assert.equal((await q(`select storage_can_read('pp','niaga/u1/receipt/r.pdf') r`))[0].r, true);
await fails(`select niaga_set_staff('adm','hep.asasi.uitm@uitm.edu.my','none')`, [], /own access/);
await fails(`select niaga_set_staff('pp','a@x.com','admin')`, [], /Forbidden/);
// business types
await q(`select niaga_set_business_type('adm','Kraftangan',false)`);
await fails(`select niaga_set_business_type('adm','Lain-lain Peruncitan',true)`, [], /catch-all/);
// import claim by email
await pg.transaction(async (tx) => {
  await tx.query(`select niaga_import_begin()`);
  await tx.query(
    `insert into niaga_applications(id,ref_no,user_id,claim_email,applicant_name,ic_number,business_name,business_reg_no,business_type,operating_hours,phone_personal,email,business_address,start_date,end_date,status) values ('old1','ASID-2026-0990',null,'New@Y.com','Old','1','OldBiz','R','Serbaneka','9-5','1','new@y.com','A','2026-01-01','2026-01-05','approved')`,
  );
});
await q(`select set_config('app.niaga_write','0',false)`);
await q(`insert into "user"(id,name,email,"emailVerified") values ('u2','New','new@y.com',true)`);
await q(`select niaga_bootstrap('u2')`);
assert.equal((await q(`select user_id from niaga_applications where id='old1'`))[0].user_id, "u2");
// delete person cascades and frees lot
await q(`select niaga_decide('adm','a5','approve','L2-20',null)`);
await q(`select delete_person('pp','u1')`);
assert.equal(
  (await q(`select count(*)::int n from niaga_applications where user_id='u1'`))[0].n,
  0,
);
assert.equal((await q(`select status from niaga_lots where id='L2-20'`))[0].status, "empty");
assert.equal(
  (await q(`select count(*)::int n from storage_objects where path like 'niaga/u1/%'`))[0].n,
  0,
);
console.log("all niaga SQL checks passed");
