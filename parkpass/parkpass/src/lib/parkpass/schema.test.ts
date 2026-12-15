import assert from "node:assert/strict";
import { test } from "node:test";
import { applicationFieldsSchema, normalizePlate, plateKey, todayKL } from "./schema.ts";

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const base = () => {
  const today = todayKL();
  return {
    fullName: "Aina Sofea",
    phone: "012-345 6789",
    address: "Block A, Dahlia",
    vehiclePlate: "abc  1234",
    vehicleModel: "Myvi",
    vehicleColor: "Red",
    startDate: today,
    endDate: addDays(today, 30),
  };
};

const messages = (input: Record<string, unknown>) => {
  const result = applicationFieldsSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

test("plates are uppercased and whitespace-collapsed", () => {
  assert.equal(normalizePlate("  abc   1234 "), "ABC 1234");
  const result = applicationFieldsSchema.safeParse(base());
  assert.ok(result.success);
  assert.equal(result.data.vehiclePlate, "ABC 1234");
});

test("plateKey ignores spaces and punctuation", () => {
  assert.equal(plateKey("ABC 1234"), plateKey("abc-1234"));
  assert.equal(plateKey("ABC 1234"), "ABC1234");
  assert.notEqual(plateKey("ABC 1234"), plateKey("ABC 1235"));
});

test("a plate with no letters or digits is rejected", () => {
  assert.deepEqual(messages({ ...base(), vehiclePlate: "--" }), ["Vehicle plate is required"]);
});

test("start date in the past is rejected, today is accepted", () => {
  const today = todayKL();
  assert.deepEqual(messages({ ...base(), startDate: addDays(today, -1) }), ["Start date cannot be in the past"]);
  assert.deepEqual(messages({ ...base(), startDate: today, endDate: today }), []);
});

test("end before start is rejected", () => {
  const today = todayKL();
  assert.deepEqual(
    messages({ ...base(), startDate: addDays(today, 5), endDate: addDays(today, 2) }),
    ["End date must be on or after the start date"],
  );
});

test("rentals longer than 12 months are rejected, exactly 365 days after start is allowed", () => {
  const today = todayKL();
  assert.deepEqual(messages({ ...base(), endDate: addDays(today, 365) }), []);
  assert.deepEqual(messages({ ...base(), endDate: addDays(today, 366) }), ["A rental can be at most 12 months"]);
  assert.deepEqual(messages({ ...base(), endDate: "2200-12-31" }), ["A rental can be at most 12 months"]);
});

test("todayKL is a YYYY-MM-DD string and follows Kuala Lumpur, not UTC", () => {
  assert.match(todayKL(), /^\d{4}-\d{2}-\d{2}$/);
  // 2026-12-14 17:00 UTC is already 2026-12-15 01:00 in Kuala Lumpur.
  assert.equal(todayKL(new Date("2026-12-14T17:00:00Z")), "2026-12-15");
  assert.equal(todayKL(new Date("2026-12-14T15:59:00Z")), "2026-12-14");
});
