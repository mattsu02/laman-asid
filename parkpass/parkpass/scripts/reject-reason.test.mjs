// Parking rejections carry a reason: required, capped at 500 characters,
// shown to the applicant, logged, and blanked by the 30-day purge.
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
const fails = async (t, p, re) => {
  try {
    await q(t, p);
    assert.fail("expected failure: " + t);
  } catch (e) {
    if (e.code === "ERR_ASSERTION") throw e;
    assert.match(e.message, re);
  }
};
await q(`insert into "user"(id,name,email,"emailVerified") values ('u1','Applicant','a@x.com',true),('u2','Second','b@x.com',true),('adm','Staff','s@x.com',true)`);
await q(`select set_config('app.role_write','1',false)`);
await q(`insert into user_roles(user_id,role) values('adm','admin'),('u1','applicant'),('u2','applicant')`);
await q(`select set_config('app.role_write','0',false)`);
const b64 = Buffer.from("%PDF-1.4 test").toString("base64");
async function apply(id, plate, user = "u1") {
  for (const kind of ["licence", "insurance", "road_tax", "ic"]) {
    await q(`select storage_put($3,$1,$3,'application/pdf',$2)`, [`${user}/${kind}/${id}.pdf`, b64, user]);
  }
  const start = new Date(Date.now() + 86400e3 * 2).toISOString().slice(0, 10);
  const end = new Date(Date.now() + 86400e3 * 40).toISOString().slice(0, 10);
  await q(
    `insert into applications(id,user_id,full_name,phone,address,vehicle_plate,vehicle_model,vehicle_color,start_date,end_date,licence_path,insurance_path,road_tax_path,ic_path)
     values ($1,$8,'Ali Bin Abu','012-3456789','Kolej Tualang','${plate}','Myvi','Red',$2,$3,$4,$5,$6,$7)`,
    [id, start, end, `${user}/licence/${id}.pdf`, `${user}/insurance/${id}.pdf`, `${user}/road_tax/${id}.pdf`, `${user}/ic/${id}.pdf`, user],
  );
}
await apply("a1", "ABC1");
const call = (action, reason) =>
  q(`select admin_update_application('adm','a1',$1,null,null,null,$2)`, [action, reason]);
await fails(`select admin_update_application('adm','a1','reject',null,null,null,null)`, [], /Write a reason/);
await fails(`select admin_update_application('adm','a1','reject',null,null,null,'   ')`, [], /Write a reason/);
await fails(`select admin_update_application('adm','a1','reject',null,null,null,$1)`, ["x".repeat(501)], /500 characters/);
// the old six-argument signature still works for other actions, but cannot reject without a reason
await fails(`select admin_update_application('adm','a1','reject',null,null,null)`, [], /Write a reason/);
await fails(`select admin_update_application('u1','a1','reject',null,null,null,'nope')`, [], /Forbidden/);
assert.equal((await q(`select status from applications where id='a1'`))[0].status, "pending");
await call("reject", "  Road tax copy has expired. Upload the current one.  ");
let row = (await q(`select status, reject_reason from applications where id='a1'`))[0];
assert.deepEqual(row, { status: "rejected", reject_reason: "Road tax copy has expired. Upload the current one." });
let ev = await q(`select detail from application_events where application_id='a1' and action='rejected'`);
assert.equal(ev[0].detail, "Road tax copy has expired. Upload the current one.");
// applicant cannot write the column directly
await fails(`update applications set reject_reason='hacked' where id='a1'`, [], /Direct updates/);
// accept ignores any reason passed
await apply("a2", "ABC2");
await q(`select admin_update_application('adm','a2','accept','80.00',null,null,'should be ignored')`);
assert.equal((await q(`select reject_reason from applications where id='a2'`))[0].reject_reason, null);
// a second applicant's rejection, which the purge below must leave alone
await apply("a3", "ABC3", "u2");
await q(`select admin_update_application('adm','a3','reject',null,null,null,'Wrong plate')`);
// purge blanks the reason and its history line
// backdate past the 30 days; triggers off so the guard does not reset updated_at
await q(`set session_replication_role = replica`);
await q(`update applications set updated_at = now() - interval '31 days' where id='a1'`);
await q(`set session_replication_role = origin`);
await q(`select purge_old_application_data()`);
row = (await q(`select purged_at is not null as purged, reject_reason from applications where id='a1'`))[0];
assert.deepEqual(row, { purged: true, reject_reason: null });
ev = await q(`select detail from application_events where application_id='a1' and action='rejected'`);
assert.equal(ev[0].detail, null);
// an unrelated rejection keeps its reason
assert.equal((await q(`select reject_reason from applications where id='a3'`))[0].reject_reason, "Wrong plate");
console.log("reject-reason: all checks passed");
