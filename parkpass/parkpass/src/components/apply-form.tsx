import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { Check, CheckCircle2, Circle, ShieldCheck, Upload } from "lucide-react";
import { useMe } from "@/components/app-shell";
import { Spinner } from "@/components/spinner";
import { Plate } from "@/components/plate";
import { submitApplication } from "@/lib/parkpass/api";
import { uploadPrivateFile } from "@/lib/parkpass/files";
import { stashNext } from "@/lib/parkpass/next-path";
import { applicationFieldsSchema, MAX_RENTAL_SPAN_DAYS, todayKL } from "@/lib/parkpass/schema";
import { PAYMENT } from "@/lib/parkpass/payment";
import { alertError, alertSuccess } from "@/lib/parkpass/alert";
import { textOf, useI18n } from "@/lib/parkpass/i18n";

const DRAFT_KEY = "parkpass-apply-draft";
const DRAFT_FIELDS = [
  "fullName", "phone", "address", "vehiclePlate", "vehicleModel", "vehicleColor", "startDate", "endDate",
] as const;
type DraftField = (typeof DRAFT_FIELDS)[number];

function addDays(date: string, days: number): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <span className="err" id={`err-${id}`} role="alert">
      {message}
    </span>
  ) : null;
}

export function ApplyForm() {
  const router = useRouter();
  const { user, authPending } = useMe();
  const { t, lang } = useI18n();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [vehiclePlate, setVehiclePlate] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");
  const [vehicleColor, setVehicleColor] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [licence, setLicence] = useState<File | null>(null);
  const [insurance, setInsurance] = useState<File | null>(null);
  const [roadTax, setRoadTax] = useState<File | null>(null);
  const [ic, setIc] = useState<File | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [draftReady, setDraftReady] = useState(false);
  const today = useMemo(() => todayKL(), []);

  // Keep the typed text across the sign-in redirect (documents cannot be kept).
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as Partial<Record<DraftField, unknown>>;
        const text = (key: DraftField) => (typeof draft[key] === "string" ? (draft[key] as string) : "");
        setFullName(text("fullName"));
        setPhone(text("phone"));
        setAddress(text("address"));
        setVehiclePlate(text("vehiclePlate"));
        setVehicleModel(text("vehicleModel"));
        setVehicleColor(text("vehicleColor"));
        setStartDate(text("startDate"));
        setEndDate(text("endDate"));
      }
    } catch {
      // Storage can be unavailable or hold junk; start with an empty form.
    }
    setDraftReady(true);
  }, []);

  useEffect(() => {
    if (!draftReady) return;
    try {
      window.sessionStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ fullName, phone, address, vehiclePlate, vehicleModel, vehicleColor, startDate, endDate }),
      );
    } catch {
      // Ignore: the draft is a convenience only.
    }
  }, [draftReady, fullName, phone, address, vehiclePlate, vehicleModel, vehicleColor, startDate, endDate]);

  function aria(field: DraftField) {
    return fieldErrors[field]
      ? ({ "aria-invalid": true, "aria-describedby": `err-${field}` } as const)
      : ({} as const);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    if (!user) {
      stashNext("/");
      await router.navigate({ to: "/login" });
      return;
    }
    const parsed = applicationFieldsSchema.safeParse({
      fullName, phone, address, vehiclePlate, vehicleModel, vehicleColor, startDate, endDate,
    });
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key && !errors[key]) errors[key] = textOf(lang, issue.message);
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    if (!licence || !insurance || !roadTax || !ic) {
      setNotice(t.docsMissing);
      void alertError(t.docsMissingTitle, t.docsMissing);
      return;
    }
    setBusy(true);
    setProgress(0);
    try {
      const track = (upload: Promise<string>) =>
        upload.then((path) => {
          setProgress((done) => done + 1);
          return path;
        });
      const [licencePath, insurancePath, roadTaxPath, icPath] = await Promise.all([
        track(uploadPrivateFile(licence, "licence")),
        track(uploadPrivateFile(insurance, "insurance")),
        track(uploadPrivateFile(roadTax, "road_tax")),
        track(uploadPrivateFile(ic, "ic")),
      ]);
      const result = await submitApplication({
        data: {
          ...parsed.data,
          licencePath,
          insurancePath,
          roadTaxPath,
          icPath,
        },
      });
      if (!result.ok) {
        setNotice(textOf(lang, result.message));
        void alertError(t.appNotSent, textOf(lang, result.message));
        return;
      }
      try {
        window.sessionStorage.removeItem(DRAFT_KEY);
      } catch {
        // Ignore.
      }
      await alertSuccess(t.appSent, t.appSentBody);
      await router.navigate({ to: "/applications" });
    } catch (err) {
      const text = err instanceof Error ? err.message : t.genericError;
      setNotice(textOf(lang, text));
      void alertError(t.appNotSent, textOf(lang, text));
    } finally {
      setBusy(false);
    }
  }

  const docsDone = [licence, insurance, roadTax, ic].filter(Boolean).length;
  const driverDone = Boolean(fullName.trim() && phone.trim() && address.trim());
  const vehicleDone = Boolean(vehiclePlate.trim() && vehicleModel.trim() && vehicleColor.trim() && startDate && endDate);
  const docsComplete = docsDone === 4;

  return (
    <section className="apply-layout" id="apply">
      <form className="stack" onSubmit={onSubmit}>
        <div className="apply-head">
          <h2>{t.applyTitle}</h2>
          <p className="lede">{t.applyLede}</p>
        </div>
        {!authPending && !user ? <p className="signin-note">{t.signInToKeep}</p> : null}
        {notice ? <p className="err" role="alert">{notice}</p> : null}
        <section className={driverDone ? "step is-done" : "step"} id="step-driver" aria-labelledby="step-driver-title">
          <h3 className="step-title" id="step-driver-title">
            <StepNo n={1} done={driverDone} />
            <span className="step-copy">
              {t.driver}
              <span className="step-desc">{t.driverDesc}</span>
            </span>
          </h3>
          <div className="form-grid two">
            <label className="field">
              <span>{t.fullName}</span>
              <input {...aria("fullName")} value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" required />
              <FieldError id="fullName" message={fieldErrors.fullName} />
            </label>
            <label className="field">
              <span>{t.phone}</span>
              <input {...aria("phone")} value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" inputMode="tel" placeholder="012-345 6789" required />
              <FieldError id="phone" message={fieldErrors.phone} />
            </label>
            <label className="field span-2">
              <span>{t.address}</span>
              <textarea {...aria("address")} value={address} onChange={(event) => setAddress(event.target.value)} autoComplete="street-address" required />
              <FieldError id="address" message={fieldErrors.address} />
            </label>
          </div>
        </section>
        <section className={vehicleDone ? "step is-done" : "step"} id="step-vehicle" aria-labelledby="step-vehicle-title">
          <h3 className="step-title" id="step-vehicle-title">
            <StepNo n={2} done={vehicleDone} />
            <span className="step-copy">
              {t.vehicleDates}
              <span className="step-desc">{t.vehicleDesc}</span>
            </span>
          </h3>
          <div className="form-grid two">
            <label className="field">
              <span>{t.plate}</span>
              <input {...aria("vehiclePlate")} value={vehiclePlate} onChange={(event) => setVehiclePlate(event.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="ABC 1234" required />
              <FieldError id="vehiclePlate" message={fieldErrors.vehiclePlate} />
            </label>
            <label className="field">
              <span>{t.model}</span>
              <input {...aria("vehicleModel")} value={vehicleModel} onChange={(event) => setVehicleModel(event.target.value)} required />
              <FieldError id="vehicleModel" message={fieldErrors.vehicleModel} />
            </label>
            <label className="field span-2">
              <span>{t.color}</span>
              <input {...aria("vehicleColor")} value={vehicleColor} onChange={(event) => setVehicleColor(event.target.value)} required />
              <FieldError id="vehicleColor" message={fieldErrors.vehicleColor} />
            </label>
            <label className="field">
              <span>{t.startDate}</span>
              <input {...aria("startDate")} type="date" value={startDate} min={today} onChange={(event) => setStartDate(event.target.value)} required />
              <FieldError id="startDate" message={fieldErrors.startDate} />
            </label>
            <label className="field">
              <span>{t.endDate}</span>
              <input {...aria("endDate")} type="date" value={endDate} min={startDate || today} max={startDate ? addDays(startDate, MAX_RENTAL_SPAN_DAYS) : undefined} onChange={(event) => setEndDate(event.target.value)} required />
              <FieldError id="endDate" message={fieldErrors.endDate} />
            </label>
          </div>
        </section>
        <section className={docsComplete ? "step is-done" : "step"} id="step-docs" aria-labelledby="step-docs-title">
          <h3 className="step-title" id="step-docs-title">
            <StepNo n={3} done={docsComplete} />
            <span className="step-copy">
              {t.documents}
              <span className="step-desc">{t.docsDesc}</span>
            </span>
          </h3>
          <div className="form-grid two">
            <FileField label={t.licence} file={licence} onFile={setLicence} hint={t.fileHint} />
            <FileField label={t.insurance} file={insurance} onFile={setInsurance} hint={t.fileHint} />
            <FileField label={t.roadTax} file={roadTax} onFile={setRoadTax} hint={t.fileHint} />
            <FileField label={t.ic} file={ic} onFile={setIc} hint={t.fileHint} />
          </div>
        </section>
        <div className="apply-actions">
          <p className="muted">{docsDone === 4 ? t.docsAll : t.docsLeft(4 - docsDone)}</p>
          <button type="submit" className="btn btn-signal btn-lg" disabled={busy || authPending}>
            {busy ? <Spinner /> : null}
            {busy ? `${t.submitting} ${progress}/4` : user ? t.submit : t.signInToSubmit}
          </button>
        </div>
      </form>
      <aside className="apply-side">
        <div className="side-card progress-card">
          <h3>{t.progressTitle}</h3>
          <div
            className="progress-bar"
            role="progressbar"
            aria-label={t.progressTitle}
            aria-valuemin={0}
            aria-valuemax={3}
            aria-valuenow={[driverDone, vehicleDone, docsComplete].filter(Boolean).length}
          >
            <span style={{ width: `${([driverDone, vehicleDone, docsComplete].filter(Boolean).length / 3) * 100}%` }} />
          </div>
          <ol className="progress-list">
            <ProgressItem href="#step-driver" label={t.driver} done={driverDone} t={t} />
            <ProgressItem href="#step-vehicle" label={t.vehicleDates} done={vehicleDone} t={t} />
            <ProgressItem href="#step-docs" label={`${t.documents} · ${docsDone}/4`} done={docsComplete} t={t} />
          </ol>
        </div>
        <PermitPreview
          name={fullName}
          plate={vehiclePlate}
          model={vehicleModel}
          color={vehicleColor}
          start={startDate}
          end={endDate}
          docsDone={docsDone}
          t={t}
        />
        <div className="side-card">
          <h3>{t.payAfter}</h3>
          <p>{t.payAfterBody}</p>
          <div className="acct-chip">
            <span>{PAYMENT.bankShort}</span>
            <strong>{PAYMENT.accountNumber}</strong>
          </div>
        </div>
        <p className="side-card"><ShieldCheck size={18} aria-hidden="true" />{t.keepNote}</p>
      </aside>
    </section>
  );
}

function StepNo({ n, done }: { n: number; done: boolean }) {
  return (
    <span className="step-no" aria-hidden="true">
      {done ? <Check size={18} strokeWidth={3} /> : n}
    </span>
  );
}

function ProgressItem({
  href,
  label,
  done,
  t,
}: {
  href: string;
  label: string;
  done: boolean;
  t: ReturnType<typeof useI18n>["t"];
}) {
  return (
    <li className={done ? "is-done" : undefined}>
      <a href={href}>
        {done ? (
          <CheckCircle2 className="progress-icon" size={20} aria-hidden="true" />
        ) : (
          <Circle className="progress-icon" size={20} aria-hidden="true" />
        )}
        <span>{label}</span>
        <span className="progress-state">{done ? t.progressDone : t.progressTodo}</span>
      </a>
    </li>
  );
}

function FileField({
  label,
  file,
  onFile,
  hint,
}: {
  label: string;
  file: File | null;
  onFile: (file: File | null) => void;
  hint: string;
}) {
  return (
    <label className={file ? "drop has-file" : "drop"}>
      <span className="drop-mark" aria-hidden="true">{file ? <Check size={20} strokeWidth={2.5} /> : <Upload size={18} />}</span>
      <span>
        <b>{label}</b>
        <small>{file ? file.name : hint}</small>
      </span>
      <input
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        onChange={(event) => onFile(event.target.files?.[0] ?? null)}
        required
      />
    </label>
  );
}

function PermitPreview({
  name,
  plate,
  model,
  color,
  start,
  end,
  docsDone,
  t,
}: {
  name: string;
  plate: string;
  model: string;
  color: string;
  start: string;
  end: string;
  docsDone: number;
  t: ReturnType<typeof useI18n>["t"];
}) {
  const days = start && end
    ? Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1)
    : 0;
  const when = (value: string) => {
    if (!value) return "—";
    const [year, month, day] = value.split("-");
    if (!year || !month || !day) return value;
    return `${day}/${month}/${year}`;
  };
  return (
    <figure>
      <div className="permit" aria-label={t.draft}>
        <span className="permit-hole" aria-hidden="true" />
        <div className="permit-top">
          <img src="/logo.png" alt="" className="permit-logo" />
          <span className="permit-draft">{t.draft}</span>
        </div>
        <p className="permit-k">{t.plate}</p>
        <p className="permit-plate"><Plate value={plate} placeholder="ABC 1234" size="lg" /></p>
        <dl>
          <div className="wide">
            <dt>{t.holder}</dt>
            <dd>{name || t.fullName}</dd>
          </div>
          <div>
            <dt>{t.from}</dt>
            <dd>{when(start)}</dd>
          </div>
          <div>
            <dt>{t.until}</dt>
            <dd>{when(end)}</dd>
          </div>
          <div className="wide">
            <dt>{t.vehicle}</dt>
            <dd>{[color, model].filter(Boolean).join(" ") || "—"}</dd>
          </div>
        </dl>
        <p className="permit-k">UiTM Kampus Dengkil</p>
      </div>
      <figcaption className="permit-cap">
        <span>{days > 0 ? t.daysLabel(days) : t.pickDates}</span>
        <span>{t.docsProgress(docsDone)}</span>
      </figcaption>
    </figure>
  );
}
