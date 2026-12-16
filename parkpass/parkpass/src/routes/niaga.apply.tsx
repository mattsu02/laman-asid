import { useEffect, useMemo, useRef, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Check, FileCheck2, Trash2, Upload } from "lucide-react";
import type { ZodIssue } from "zod";
import { RequireAuth, useMe } from "@/components/app-shell";
import { rm } from "@/components/niaga/bits";
import { Spinner } from "@/components/spinner";
import { alertError, alertSuccess } from "@/lib/parkpass/alert";
import { uploadPrivateFile, type UploadKind } from "@/lib/parkpass/files";
import { pageMeta } from "@/lib/parkpass/schema";
import { PAYMENT } from "@/lib/parkpass/payment";
import { listBusinessTypes, submitNiaga } from "@/lib/niaga/api";
import { formatShortRange, todayKL } from "@/lib/niaga/dates";
import { niagaError, useNiagaCopy } from "@/lib/niaga/i18n";
import {
  DEFAULT_DAILY_RATE,
  MAX_BOOKING_DAYS,
  businessStep,
  daysBetween,
  isFoodBusiness,
  placeStep,
  rentalFee,
  saleItemSchema,
  vehicleSchema,
  workerSchema,
} from "@/lib/niaga/schema";

export const Route = createFileRoute("/niaga/apply")({
  head: () =>
    pageMeta(
      "Mohon tapak niaga — Laman ASiD",
      "Apply for a 10 × 10 ft trading lot at Pusat Asasi UiTM Dengkil.",
    ),
  component: () => (
    <RequireAuth>
      <ApplyPage />
    </RequireAuth>
  ),
});

type Upload = { path: string; name: string; size: number };
type Worker = { name: string; ic: string; phone: string; typhoid: Upload | null };
type Vehicle = {
  plate: string;
  model: string;
  driverName: string;
  driverIc: string;
  phone: string;
};
type Item = { item: string; quantity: string; price: string; notes: string };

type Draft = {
  applicantName: string;
  icNumber: string;
  email: string;
  phonePersonal: string;
  phoneOffice: string;
  businessName: string;
  businessRegNo: string;
  businessType: string;
  businessAddress: string;
  preferredFloor: 1 | 2 | null;
  startDate: string;
  endDate: string;
  operatingHours: string;
  workers: Worker[];
  vehicles: Vehicle[];
  salesItems: Item[];
  receipt: Upload | null;
  documents: Upload[];
  declared: boolean;
};

const emptyWorker = (): Worker => ({ name: "", ic: "", phone: "", typhoid: null });
const emptyVehicle = (): Vehicle => ({
  plate: "",
  model: "",
  driverName: "",
  driverIc: "",
  phone: "",
});
const emptyItem = (): Item => ({ item: "", quantity: "", price: "", notes: "" });

function blankDraft(name = "", email = ""): Draft {
  return {
    applicantName: name,
    icNumber: "",
    email,
    phonePersonal: "",
    phoneOffice: "",
    businessName: "",
    businessRegNo: "",
    businessType: "",
    businessAddress: "",
    preferredFloor: null,
    startDate: "",
    endDate: "",
    operatingHours: "",
    workers: [emptyWorker()],
    vehicles: [],
    salesItems: [emptyItem(), emptyItem(), emptyItem()],
    receipt: null,
    documents: [],
    declared: false,
  };
}

const DRAFT_VERSION = 1;
const draftKey = (userId: string) => `laman-asid:niaga-draft:${userId}`;

function readDraft(userId: string): { draft: Draft; step: number; reached: number } | null {
  try {
    const raw = localStorage.getItem(draftKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { v: number; draft: Draft; step: number; reached: number };
    if (parsed.v !== DRAFT_VERSION || !parsed.draft) return null;
    return {
      draft: { ...blankDraft(), ...parsed.draft },
      step: parsed.step ?? 0,
      reached: parsed.reached ?? 0,
    };
  } catch {
    return null;
  }
}

type Errors = Record<string, string>;

function issuesToErrors(issues: ZodIssue[], prefix = ""): Errors {
  const out: Errors = {};
  for (const issue of issues) {
    const key = prefix + issue.path.join(".");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

function ApplyPage() {
  const { user } = useMe();
  const { n, lang } = useNiagaCopy();
  const navigate = useNavigate();
  const userId = user?.id ?? "anon";
  const [draft, setDraft] = useState<Draft>(() =>
    blankDraft(user?.displayName ?? "", user?.primaryEmail ?? ""),
  );
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [types, setTypes] = useState<string[]>([]);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const loaded = useRef(false);
  const submitted = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const err = (key: string) => (errors[key] ? niagaError(lang, errors[key]) : undefined);

  useEffect(() => {
    const saved = readDraft(userId);
    if (saved) {
      setDraft(saved.draft);
      setStep(Math.min(saved.step, 4));
      setReached(Math.min(saved.reached, 4));
    }
    loaded.current = true;
  }, [userId]);

  useEffect(() => {
    let cancel = false;
    listBusinessTypes()
      .then((rows) => !cancel && setTypes(rows))
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!loaded.current || submitted.current) return;
    const timer = window.setTimeout(() => {
      if (submitted.current) return;
      try {
        localStorage.setItem(
          draftKey(userId),
          JSON.stringify({ v: DRAFT_VERSION, draft, step, reached }),
        );
        setSavedAt(
          new Date().toLocaleTimeString(lang === "ms" ? "ms-MY" : "en-MY", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
      } catch {
        // Storage full or blocked: the form still works, only the draft is lost.
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draft, step, reached, userId, lang]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    if (errors[key as string]) setErrors((e) => ({ ...e, [key as string]: "" }));
  };
  const setRow = <K extends "workers" | "vehicles" | "salesItems">(
    list: K,
    index: number,
    patch: Partial<Draft[K][number]>,
  ) => {
    setDraft((d) => ({
      ...d,
      [list]: (d[list] as Draft[K][number][]).map((row, i) =>
        i === index ? { ...row, ...patch } : row,
      ),
    }));
    const keys = Object.keys(patch).map(
      (k) => `${list}.${index}.${k === "typhoid" ? "typhoidPath" : k}`,
    );
    if (keys.some((k) => errors[k]))
      setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));
  };

  const food = isFoodBusiness(draft.businessType);
  const days =
    draft.startDate && draft.endDate && draft.endDate >= draft.startDate
      ? daysBetween(draft.startDate, draft.endDate)
      : 0;
  const filledItems = draft.salesItems.filter(
    (row) => row.item.trim() || row.quantity.trim() || row.price.trim(),
  );
  const missingTyphoid = food ? draft.workers.filter((w) => !w.typhoid).length : 0;

  function validate(which: number): Errors {
    if (which === 0) {
      const result = businessStep.safeParse(draft);
      const out = result.success ? {} : issuesToErrors(result.error.issues);
      if (!out.businessType && types.length > 0 && !types.includes(draft.businessType))
        out.businessType = "Choose a business type";
      return out;
    }
    if (which === 1) {
      const result = placeStep.safeParse(draft);
      const out = result.success ? {} : issuesToErrors(result.error.issues);
      if (!out.startDate && draft.startDate < todayKL())
        out.startDate = "The start date cannot be in the past";
      if (!out.endDate && !out.startDate && draft.endDate < draft.startDate)
        out.endDate = "The end date must be on or after the start date";
      if (
        !out.endDate &&
        !out.startDate &&
        daysBetween(draft.startDate, draft.endDate) > MAX_BOOKING_DAYS + 1
      ) {
        out.endDate = "A booking can be at most 180 days";
      }
      return out;
    }
    if (which === 2) {
      let out: Errors = {};
      draft.workers.forEach((w, i) => {
        const r = workerSchema.safeParse({ ...w, typhoidPath: w.typhoid?.path ?? null });
        if (!r.success) out = { ...issuesToErrors(r.error.issues, `workers.${i}.`), ...out };
        if (food && !w.typhoid)
          out[`workers.${i}.typhoidPath`] =
            "Every worker handling food needs a typhoid certificate";
      });
      draft.vehicles.forEach((v, i) => {
        const r = vehicleSchema.safeParse(v);
        if (!r.success) out = { ...issuesToErrors(r.error.issues, `vehicles.${i}.`), ...out };
      });
      return out;
    }
    if (which === 3) {
      let out: Errors = {};
      if (filledItems.length === 0) out["salesItems"] = "Add at least one item you will sell";
      draft.salesItems.forEach((row, i) => {
        if (!(row.item.trim() || row.quantity.trim() || row.price.trim())) return;
        const r = saleItemSchema.safeParse(row);
        if (!r.success) out = { ...issuesToErrors(r.error.issues, `salesItems.${i}.`), ...out };
      });
      return out;
    }
    const out: Errors = {};
    if (!draft.receipt) out.receipt = "Upload your payment receipt";
    if (!draft.declared) out.declared = n.needDeclaration;
    return out;
  }

  function focusFirstError() {
    window.requestAnimationFrame(() => {
      const el = formRef.current?.querySelector<HTMLElement>(
        '[aria-invalid="true"], .is-invalid button, .is-invalid input',
      );
      el?.focus();
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  function go(next: number) {
    if (next > step) {
      const found = validate(step);
      if (Object.values(found).some(Boolean)) {
        setErrors(found);
        focusFirstError();
        return;
      }
    }
    setErrors({});
    setStep(next);
    setReached((r) => Math.max(r, next));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function send() {
    for (let s = 0; s <= 4; s += 1) {
      const found = validate(s);
      if (Object.values(found).some(Boolean)) {
        setStep(s);
        setErrors(found);
        focusFirstError();
        return;
      }
    }
    setSending(true);
    try {
      const result = await submitNiaga({
        data: {
          applicantName: draft.applicantName,
          icNumber: draft.icNumber,
          email: draft.email,
          phonePersonal: draft.phonePersonal,
          phoneOffice: draft.phoneOffice,
          businessName: draft.businessName,
          businessRegNo: draft.businessRegNo,
          businessType: draft.businessType,
          businessAddress: draft.businessAddress,
          preferredFloor: draft.preferredFloor,
          startDate: draft.startDate,
          endDate: draft.endDate,
          operatingHours: draft.operatingHours,
          workers: draft.workers.map((w) => ({
            name: w.name,
            ic: w.ic,
            phone: w.phone,
            typhoidPath: w.typhoid?.path ?? null,
          })),
          vehicles: draft.vehicles,
          salesItems: filledItems,
          receiptPath: draft.receipt?.path ?? "",
          documentPaths: draft.documents.map((d) => d.path),
        },
      });
      if (!result.ok) {
        await alertError(n.notSent, niagaError(lang, result.message));
        return;
      }
      submitted.current = true;
      try {
        localStorage.removeItem(draftKey(userId));
      } catch {
        // ignore
      }
      await alertSuccess(n.sentTitle, n.sentBody(result.refNo), n.seeStatus);
      await navigate({ to: "/niaga/$id", params: { id: result.id } });
    } catch (e) {
      await alertError(
        n.notSent,
        niagaError(
          lang,
          e instanceof Error ? e.message : "Something went wrong. Please try again.",
        ),
      );
    } finally {
      setSending(false);
    }
  }

  const stepCount = n.steps.length;

  return (
    <section className="apply-niaga">
      <div className="apply-niaga-top rise r1">
        <div>
          <p className="crumbs">
            <Link to="/niaga">{n.myTitle}</Link> <span>/ {n.applyTitle}</span>
          </p>
          <h1>{n.applyTitle}</h1>
        </div>
        {savedAt ? (
          <span className="draft-note" role="status">
            <Check size={16} aria-hidden="true" />
            {n.draftSaved} {savedAt}
          </span>
        ) : null}
      </div>

      <div className="apply-niaga-grid">
        <nav className="stepper" aria-label={n.stepOf(step + 1, stepCount)}>
          <ol>
            {n.steps.map((label, i) => {
              const done = i < step || (i <= reached && i !== step && i < reached);
              const state = i === step ? "is-current" : done ? "is-done" : "";
              return (
                <li key={label} className={state} aria-current={i === step ? "step" : undefined}>
                  {i <= reached && i !== step ? (
                    <button type="button" onClick={() => go(i)}>
                      <StepMark index={i} done={done} />
                      {label}
                    </button>
                  ) : (
                    <span>
                      <StepMark index={i} done={false} current={i === step} />
                      {label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="stepper-count">{n.stepOf(step + 1, stepCount)}</p>
        </nav>

        <form
          ref={formRef}
          className="apply-niaga-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (step < 4) go(step + 1);
            else void send();
          }}
        >
          <div key={step} className="step-enter">
            {step === 0 ? (
              <fieldset className="niaga-set">
                <legend>{n.steps[0]}</legend>
                <div className="grid-2">
                  <TextField
                    label={n.applicantName}
                    value={draft.applicantName}
                    onChange={(v) => set("applicantName", v)}
                    error={err("applicantName")}
                    autoComplete="name"
                    name="applicantName"
                  />
                  <TextField
                    label={n.icNumber}
                    value={draft.icNumber}
                    onChange={(v) => set("icNumber", v)}
                    error={err("icNumber")}
                    mono
                    name="icNumber"
                    hint="000000-00-0000"
                  />
                  <TextField
                    label={n.email}
                    type="email"
                    value={draft.email}
                    onChange={(v) => set("email", v)}
                    error={err("email")}
                    autoComplete="email"
                    name="email"
                  />
                  <TextField
                    label={n.phonePersonal}
                    type="tel"
                    value={draft.phonePersonal}
                    onChange={(v) => set("phonePersonal", v)}
                    error={err("phonePersonal")}
                    autoComplete="tel"
                    name="phonePersonal"
                  />
                  <TextField
                    label={n.phoneOffice}
                    optional={n.optional}
                    type="tel"
                    value={draft.phoneOffice}
                    onChange={(v) => set("phoneOffice", v)}
                    error={err("phoneOffice")}
                    name="phoneOffice"
                  />
                </div>
                <div className="grid-2">
                  <TextField
                    label={n.businessName}
                    value={draft.businessName}
                    onChange={(v) => set("businessName", v)}
                    error={err("businessName")}
                    autoComplete="organization"
                    name="businessName"
                  />
                  <TextField
                    label={n.businessRegNo}
                    value={draft.businessRegNo}
                    onChange={(v) => set("businessRegNo", v)}
                    error={err("businessRegNo")}
                    mono
                    name="businessRegNo"
                  />
                  <div className="field">
                    <label htmlFor="businessType">{n.businessType}</label>
                    <select
                      id="businessType"
                      value={draft.businessType}
                      aria-invalid={err("businessType") ? true : undefined}
                      aria-describedby={err("businessType") ? "businessType-err" : undefined}
                      onChange={(e) => set("businessType", e.target.value)}
                    >
                      <option value="">{n.chooseType}</option>
                      {types.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                    {err("businessType") ? (
                      <p id="businessType-err" className="err">
                        {err("businessType")}
                      </p>
                    ) : null}
                  </div>
                </div>
                <TextField
                  label={n.businessAddress}
                  value={draft.businessAddress}
                  onChange={(v) => set("businessAddress", v)}
                  error={err("businessAddress")}
                  multiline
                  autoComplete="street-address"
                  name="businessAddress"
                />
                {food ? <FoodNotice type={draft.businessType} /> : null}
              </fieldset>
            ) : null}

            {step === 1 ? (
              <fieldset className="niaga-set">
                <legend>{n.steps[1]}</legend>
                <div className="field">
                  <span id="floor-label">{n.preferredFloor}</span>
                  <div className="seg" role="radiogroup" aria-labelledby="floor-label">
                    {([null, 1, 2] as const).map((value) => (
                      <button
                        key={String(value)}
                        type="button"
                        role="radio"
                        aria-checked={draft.preferredFloor === value}
                        className={draft.preferredFloor === value ? "is-on" : ""}
                        onClick={() => set("preferredFloor", value)}
                      >
                        {value === null ? n.anyFloor : n.floor(value)}
                      </button>
                    ))}
                  </div>
                  <p className="hint">{n.floorHint}</p>
                </div>
                <div className="grid-2">
                  <TextField
                    label={n.startDate}
                    type="date"
                    value={draft.startDate}
                    min={todayKL()}
                    onChange={(v) => set("startDate", v)}
                    error={err("startDate")}
                    name="startDate"
                  />
                  <TextField
                    label={n.endDate}
                    type="date"
                    value={draft.endDate}
                    min={draft.startDate || todayKL()}
                    onChange={(v) => set("endDate", v)}
                    error={err("endDate")}
                    name="endDate"
                  />
                </div>
                <TextField
                  label={n.operatingHours}
                  value={draft.operatingHours}
                  onChange={(v) => set("operatingHours", v)}
                  error={err("operatingHours")}
                  hint={n.hoursHint}
                  name="operatingHours"
                />
              </fieldset>
            ) : null}

            {step === 2 ? (
              <>
                {food ? <FoodNotice type={draft.businessType} /> : null}
                <fieldset className="niaga-set">
                  <legend>{n.workers}</legend>
                  <p className="hint">{n.workersHint}</p>
                  {draft.workers.map((w, i) => (
                    <div
                      key={i}
                      className={`row-card${err(`workers.${i}.typhoidPath`) ? " is-invalid" : ""}`}
                    >
                      <div className="row-card-head">
                        <h3>{n.worker(i + 1)}</h3>
                        {draft.workers.length > 1 ? (
                          <button
                            type="button"
                            className="linkish danger"
                            onClick={() =>
                              set(
                                "workers",
                                draft.workers.filter((_, j) => j !== i),
                              )
                            }
                          >
                            {n.removeWorker}
                          </button>
                        ) : null}
                      </div>
                      <div className="grid-3">
                        <TextField
                          label={n.workerName}
                          value={w.name}
                          onChange={(v) => setRow("workers", i, { name: v })}
                          error={err(`workers.${i}.name`)}
                          name={`w${i}-name`}
                        />
                        <TextField
                          label={n.icNumber}
                          value={w.ic}
                          onChange={(v) => setRow("workers", i, { ic: v })}
                          error={err(`workers.${i}.ic`)}
                          mono
                          name={`w${i}-ic`}
                        />
                        <TextField
                          label={n.workerPhone}
                          type="tel"
                          value={w.phone}
                          onChange={(v) => setRow("workers", i, { phone: v })}
                          error={err(`workers.${i}.phone`)}
                          name={`w${i}-phone`}
                        />
                      </div>
                      {food || w.typhoid ? (
                        <FileSlot
                          kind="niaga_typhoid"
                          title={n.uploadTyphoid}
                          need={
                            food
                              ? n.typhoidNeeded(w.name.trim().split(/\s+/).slice(0, 2).join(" "))
                              : undefined
                          }
                          value={w.typhoid}
                          required={food}
                          error={err(`workers.${i}.typhoidPath`)}
                          onChange={(file) => setRow("workers", i, { typhoid: file })}
                        />
                      ) : null}
                    </div>
                  ))}
                  {draft.workers.length < 20 ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-accent-line"
                      onClick={() => set("workers", [...draft.workers, emptyWorker()])}
                    >
                      {n.addWorker}
                    </button>
                  ) : null}
                </fieldset>

                <fieldset className="niaga-set">
                  <legend>
                    {n.vehicles} <span className="optional">({n.optional})</span>
                  </legend>
                  <p className="hint">{n.vehiclesHint}</p>
                  {draft.vehicles.map((v, i) => (
                    <div key={i} className="row-card">
                      <div className="row-card-head">
                        <h3>{n.vehicle(i + 1)}</h3>
                        <button
                          type="button"
                          className="linkish danger"
                          onClick={() =>
                            set(
                              "vehicles",
                              draft.vehicles.filter((_, j) => j !== i),
                            )
                          }
                        >
                          {n.removeVehicle}
                        </button>
                      </div>
                      <div className="grid-3">
                        <TextField
                          label={n.plate}
                          value={v.plate}
                          onChange={(x) => setRow("vehicles", i, { plate: x.toUpperCase() })}
                          error={err(`vehicles.${i}.plate`)}
                          mono
                          plate
                          name={`v${i}-plate`}
                        />
                        <TextField
                          label={n.model}
                          value={v.model}
                          onChange={(x) => setRow("vehicles", i, { model: x })}
                          error={err(`vehicles.${i}.model`)}
                          name={`v${i}-model`}
                        />
                        <TextField
                          label={n.driverName}
                          value={v.driverName}
                          onChange={(x) => setRow("vehicles", i, { driverName: x })}
                          error={err(`vehicles.${i}.driverName`)}
                          name={`v${i}-driver`}
                        />
                        <TextField
                          label={n.driverIc}
                          value={v.driverIc}
                          onChange={(x) => setRow("vehicles", i, { driverIc: x })}
                          error={err(`vehicles.${i}.driverIc`)}
                          mono
                          name={`v${i}-ic`}
                        />
                        <TextField
                          label={n.driverPhone}
                          type="tel"
                          value={v.phone}
                          onChange={(x) => setRow("vehicles", i, { phone: x })}
                          error={err(`vehicles.${i}.phone`)}
                          name={`v${i}-phone`}
                        />
                      </div>
                    </div>
                  ))}
                  {draft.vehicles.length < 10 ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => set("vehicles", [...draft.vehicles, emptyVehicle()])}
                    >
                      {n.addVehicle}
                    </button>
                  ) : null}
                </fieldset>
              </>
            ) : null}

            {step === 3 ? (
              <fieldset className="niaga-set">
                <legend>{n.sales}</legend>
                <p className="hint">{n.salesHint}</p>
                {err("salesItems") ? (
                  <p className="err" role="alert">
                    {err("salesItems")}
                  </p>
                ) : null}
                <div className="sales-table" role="table" aria-label={n.sales}>
                  <div className="sales-row sales-headrow" role="row">
                    <span role="columnheader">{n.item}</span>
                    <span role="columnheader">{n.quantity}</span>
                    <span role="columnheader">{n.price}</span>
                    <span role="columnheader">{n.notes}</span>
                    <span role="columnheader" className="sr-only">
                      {n.removeFile}
                    </span>
                  </div>
                  {draft.salesItems.map((row, i) => (
                    <div key={i} className="sales-row" role="row">
                      <CellInput
                        label={`${n.item} ${i + 1}`}
                        value={row.item}
                        onChange={(v) => setRow("salesItems", i, { item: v })}
                        error={err(`salesItems.${i}.item`)}
                      />
                      <CellInput
                        label={`${n.quantity} ${i + 1}`}
                        value={row.quantity}
                        onChange={(v) => setRow("salesItems", i, { quantity: v })}
                        error={err(`salesItems.${i}.quantity`)}
                      />
                      <CellInput
                        label={`${n.price} ${i + 1}`}
                        value={row.price}
                        inputMode="decimal"
                        placeholder="0.00"
                        onChange={(v) => setRow("salesItems", i, { price: v })}
                        error={err(`salesItems.${i}.price`)}
                      />
                      <CellInput
                        label={`${n.notes} ${i + 1}`}
                        value={row.notes}
                        onChange={(v) => setRow("salesItems", i, { notes: v })}
                        error={err(`salesItems.${i}.notes`)}
                      />
                      <span role="cell">
                        {draft.salesItems.length > 1 ? (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={n.removeItem(row.item)}
                            title={n.removeItem(row.item)}
                            onClick={() =>
                              set(
                                "salesItems",
                                draft.salesItems.filter((_, j) => j !== i),
                              )
                            }
                          >
                            <Trash2 size={18} aria-hidden="true" />
                          </button>
                        ) : null}
                      </span>
                    </div>
                  ))}
                </div>
                {draft.salesItems.length < 60 ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => set("salesItems", [...draft.salesItems, emptyItem()])}
                  >
                    {n.addItem}
                  </button>
                ) : null}
              </fieldset>
            ) : null}

            {step === 4 ? (
              <fieldset className="niaga-set">
                <legend>{n.documents}</legend>
                <div className="pay-to">
                  <span className="muted">{n.payTo}</span>
                  <strong>UNIVERSITI TEKNOLOGI MARA</strong>
                  <span>{PAYMENT.bankName}</span>
                  <span className="mono pay-to-acc">{PAYMENT.accountNumber}</span>
                </div>
                <div className={err("receipt") ? "is-invalid" : undefined}>
                  <h3 className="slot-title">{n.receipt}</h3>
                  <p className="hint">{n.receiptHint}</p>
                  <FileSlot
                    kind="niaga_receipt"
                    title={n.receipt}
                    value={draft.receipt}
                    required
                    error={err("receipt")}
                    onChange={(file) => set("receipt", file)}
                  />
                </div>
                <div>
                  <h3 className="slot-title">
                    {n.supporting} <span className="optional">({n.optional})</span>
                  </h3>
                  <p className="hint">{n.supportingHint}</p>
                  <div className="stack-sm">
                    {draft.documents.map((doc, i) => (
                      <FileSlot
                        key={doc.path}
                        kind="niaga_document"
                        title={n.supporting}
                        value={doc}
                        onChange={(file) =>
                          set(
                            "documents",
                            file
                              ? draft.documents.map((d, j) => (j === i ? file : d))
                              : draft.documents.filter((_, j) => j !== i),
                          )
                        }
                      />
                    ))}
                    {draft.documents.length < 6 ? (
                      <FileSlot
                        key={`new-${draft.documents.length}`}
                        kind="niaga_document"
                        title={n.supporting}
                        value={null}
                        onChange={(file) => file && set("documents", [...draft.documents, file])}
                      />
                    ) : null}
                  </div>
                </div>
                <label className={`declare${err("declared") ? " is-invalid" : ""}`}>
                  <input
                    type="checkbox"
                    checked={draft.declared}
                    aria-invalid={err("declared") ? true : undefined}
                    onChange={(e) => set("declared", e.target.checked)}
                  />
                  <span>{n.declaration}</span>
                </label>
                {err("declared") ? <p className="err">{err("declared")}</p> : null}
              </fieldset>
            ) : null}
          </div>

          <div className="step-actions">
            {step > 0 ? (
              <button type="button" className="btn btn-ghost" onClick={() => go(step - 1)}>
                {n.back(n.steps[step - 1] ?? "")}
              </button>
            ) : (
              <span />
            )}
            <span className="step-actions-end">
              {step === 2 && missingTyphoid > 0 ? (
                <span className="err-soft">
                  {lang === "ms"
                    ? `${missingTyphoid} sijil lagi diperlukan`
                    : `${missingTyphoid} more certificate${missingTyphoid > 1 ? "s" : ""} needed`}
                </span>
              ) : null}
              <button type="submit" className="btn btn-signal" disabled={sending}>
                {sending ? <Spinner /> : null}
                {step < 4 ? n.next(n.steps[step + 1] ?? "") : sending ? n.submitting : n.submit}
              </button>
            </span>
          </div>
        </form>

        <aside className="apply-summary" aria-labelledby="summary-title">
          <h2 id="summary-title">{n.summary}</h2>
          <dl>
            <dt>{n.businessName}</dt>
            <dd className="strong">{draft.businessName || "—"}</dd>
            <dt>{n.category}</dt>
            <dd>{draft.businessType || "—"}</dd>
            <dt>{n.colChoice}</dt>
            <dd>{draft.preferredFloor ? n.floor(draft.preferredFloor) : n.anyFloor}</dd>
            <dt>{n.dates}</dt>
            <dd>
              {draft.startDate && draft.endDate
                ? formatShortRange(draft.startDate, draft.endDate, lang)
                : "—"}
            </dd>
            <dt>{n.hours}</dt>
            <dd>{draft.operatingHours || "—"}</dd>
          </dl>
          <div className="estimate">
            <span className="muted">{n.estimate}</span>
            <strong>{rm(rentalFee(DEFAULT_DAILY_RATE, 1, days || 0))}</strong>
            <span className="muted">{n.estimateLine(rm(DEFAULT_DAILY_RATE), days)}</span>
          </div>
        </aside>
      </div>
    </section>
  );
}

function StepMark({ index, done, current }: { index: number; done: boolean; current?: boolean }) {
  if (done) {
    return (
      <span className="step-mark is-done" aria-hidden="true">
        <Check size={14} strokeWidth={3} />
      </span>
    );
  }
  return (
    <span className={`step-mark${current ? " is-current" : ""}`} aria-hidden="true">
      {index + 1}
    </span>
  );
}

function FoodNotice({ type }: { type: string }) {
  const { n } = useNiagaCopy();
  return (
    <div className="notice-amber" role="note">
      <AlertTriangle size={22} aria-hidden="true" />
      <p>{n.foodNotice(type)}</p>
    </div>
  );
}

type TextFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  name: string;
  error?: string;
  hint?: string;
  optional?: string;
  type?: string;
  mono?: boolean;
  plate?: boolean;
  multiline?: boolean;
  autoComplete?: string;
  min?: string;
};

function TextField({
  label,
  value,
  onChange,
  name,
  error,
  hint,
  optional,
  type = "text",
  mono,
  plate,
  multiline,
  autoComplete,
  min,
}: TextFieldProps) {
  const id = `f-${name}`;
  const describedBy =
    [error ? `${id}-err` : "", hint ? `${id}-hint` : ""].filter(Boolean).join(" ") || undefined;
  const cls = [mono ? "mono" : "", plate ? "is-plate" : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {optional ? <span className="optional"> ({optional})</span> : null}
      </label>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          rows={3}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          id={id}
          type={type}
          value={value}
          min={min}
          className={cls}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-err`} className="err">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function CellInput({
  label,
  value,
  onChange,
  error,
  inputMode,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  inputMode?: "decimal";
  placeholder?: string;
}) {
  return (
    <span role="cell" className="sales-cell">
      <input
        aria-label={label}
        value={value}
        inputMode={inputMode}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        title={error}
        onChange={(e) => onChange(e.target.value)}
      />
      {error ? <span className="err">{error}</span> : null}
    </span>
  );
}

function prettySize(bytes: number) {
  return bytes > 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** One upload: pick a file, it goes up straight away, then shows as done. */
function FileSlot({
  kind,
  title,
  need,
  value,
  required,
  error,
  onChange,
}: {
  kind: UploadKind;
  title: string;
  need?: string;
  value: Upload | null;
  required?: boolean;
  error?: string;
  onChange: (file: Upload | null) => void;
}) {
  const { n, lang } = useNiagaCopy();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const announce = useMemo(
    () => (busy ? n.uploading : value ? `${n.uploaded}: ${value.name}` : ""),
    [busy, value, n],
  );

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(file.name);
    setFailed(null);
    try {
      const path = await uploadPrivateFile(file, kind);
      onChange({ path, name: file.name, size: file.size });
    } catch (e) {
      setFailed(niagaError(lang, e instanceof Error ? e.message : "Upload failed"));
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  }

  const chooser = (
    <input
      ref={input}
      type="file"
      className="sr-only"
      accept="application/pdf,image/*"
      tabIndex={-1}
      onChange={(e) => void pick(e.target.files?.[0])}
    />
  );

  if (busy) {
    return (
      <div className="slot is-busy" role="status">
        <span className="slot-line">
          <strong>{busy}</strong>
          <span className="muted">{n.uploading}</span>
        </span>
        <span className="slot-bar" aria-hidden="true">
          <span />
        </span>
      </div>
    );
  }

  if (value) {
    return (
      <div className="slot is-done">
        <span className="slot-pop" aria-hidden="true">
          <FileCheck2 size={16} />
        </span>
        <span className="slot-line">
          <strong>{value.name}</strong>
          <span className="muted">{prettySize(value.size)}</span>
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => input.current?.click()}
        >
          {n.replaceFile}
        </button>
        {!required ? (
          <button type="button" className="linkish danger" onClick={() => onChange(null)}>
            {n.removeFile}
          </button>
        ) : null}
        {chooser}
        <span className="sr-only" role="status">
          {announce}
        </span>
      </div>
    );
  }

  const bad = Boolean(error || failed);
  return (
    <div className={`slot is-empty${bad ? " is-bad" : ""}${required ? " is-required" : ""}`}>
      <Upload size={22} aria-hidden="true" />
      <span className="slot-line">
        <strong>{title}</strong>
        {failed ? (
          <span className="err">{failed}</span>
        ) : need ? (
          <span className={bad ? "err" : "muted"}>{need}</span>
        ) : (
          <span className="muted">PDF / JPG / PNG, 4MB</span>
        )}
        {error && !need && !failed ? <span className="err">{error}</span> : null}
      </span>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        aria-invalid={bad ? true : undefined}
        onClick={() => input.current?.click()}
      >
        {n.chooseFile}
      </button>
      {chooser}
    </div>
  );
}
