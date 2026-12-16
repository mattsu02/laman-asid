#!/usr/bin/env node
/**
 * Bring the old Sistem Ruang Niaga data into Laman ASiD.
 *
 *   DATABASE_URL=postgres://… node scripts/import-niaga.mjs Sandaran_RuangNiaga_ASiD_2026-12-01.json [--dry-run]
 *
 * Input: the JSON file from the old system's "Muat Turun Fail Sandaran (.JSON)"
 * button ({ exportedAt, schemaKey, state }), or the raw `stateJson` string from
 * its Firestore document saved to a file.
 *
 * What comes over: lots (holds and manual claims), applications with workers,
 * vehicles and price lists, decisions, letter details, business types, and the
 * admin list (as Niaga staff invites). Each application is linked to its owner
 * by email the first time that person signs in with a verified address.
 *
 * What does not: uploaded files. The old system kept them in each browser's
 * IndexedDB, so they were never in the backup. Imported rows show their
 * documents as missing; staff can ask for them again if needed.
 *
 * Safe to run twice: rows that already exist (same id) are skipped. Everything
 * runs in one transaction, so a failure changes nothing.
 */
import { readFile } from "node:fs/promises";
import pg from "pg";
import { parseState, runImport } from "./import-niaga-core.mjs";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const dryRun = args.includes("--dry-run");
if (!file) {
  console.error("Usage: node scripts/import-niaga.mjs <backup.json> [--dry-run]");
  process.exit(2);
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("Set DATABASE_URL to the Laman ASiD database first.");
  process.exit(2);
}

const state = parseState(await readFile(file, "utf8"));
const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  await client.query("begin");
  const report = await runImport(client, state);
  if (dryRun) {
    await client.query("rollback");
    console.log("[import-niaga] dry run, nothing saved");
  } else {
    await client.query("commit");
  }
  console.log(
    `[import-niaga] applications ${report.applications}, lots ${report.lots}, business types ${report.types}, staff invites ${report.staff}`,
  );
  if (report.skipped.length)
    console.log(`[import-niaga] skipped:\n  ${report.skipped.join("\n  ")}`);
} catch (err) {
  await client.query("rollback").catch(() => undefined);
  console.error(
    "[import-niaga] failed, nothing was changed:",
    err instanceof Error ? err.message : err,
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
