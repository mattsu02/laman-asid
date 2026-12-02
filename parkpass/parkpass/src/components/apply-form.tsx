import { useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { useMe } from "@/components/app-shell";
import { Spinner } from "@/components/spinner";
import { submitApplication } from "@/lib/parkpass/api";
import { uploadPrivateFile } from "@/lib/parkpass/files";
import { stashNext } from "@/lib/parkpass/next-path";
import { applicationFieldsSchema } from "@/lib/parkpass/schema";
import { alertError, alertSuccess } from "@/lib/parkpass/alert";
import { textOf, useI18n } from "@/lib/parkpass/i18n";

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
    try {
      const licencePath = await uploadPrivateFile(licence, "licence");
      const insurancePath = await uploadPrivateFile(insurance, "insurance");
      const roadTaxPath = await uploadPrivateFile(roadTax, "road_tax");
      const icPath = await uploadPrivateFile(ic, "ic");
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

  return (
    <section className="apply-layout" id="apply">
      <form className="stack" onSubmit={onSubmit}>
        <div>
          <h2>{t.applyTitle}</h2>
          <p className="lede">{t.applyLede}</p>
        </div>
        {!authPending && !user ? <p className="signin-note">{t.signInToKeep}</p> : null}
        {notice ? <p className="err">{notice}</p> : null}
        <section className="step">
          <h3 className="step-title">
            <span className="step-no">1</span>
            <span className="step-copy">
              {t.driver}
              <p>{t.driverDesc}</p>
            </span>
          </h3>
          <div className="form-grid two">
            <label className="field">
              <span>{t.fullName}</span>
              <input value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" placeholder={t.fullName} required />
              {fieldErrors.fullName ? <span className="err">{fieldErrors.fullName}</span> : null}
            </label>
            <label className="field">
              <span>{t.phone}</span>
              <input value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" inputMode="tel" placeholder="012-345 6789" required />
              {fieldErrors.phone ? <span className="err">{fieldErrors.phone}</span> : null}
            </label>
            <label className="field span-2">
              <span>{t.address}</span>
              <textarea value={address} onChange={(event) => setAddress(event.target.value)} required />
              {fieldErrors.address ? <span className="err">{fieldErrors.address}</span> : null}
            </label>
          </div>
        </section>
        <section className="step">
          <h3 className="step-title">
            <span className="step-no">2</span>
            <span className="step-copy">
              {t.vehicleDates}
              <p>{t.vehicleDesc}</p>
            </span>
          </h3>
          <div className="form-grid two">
            <label className="field">
              <span>{t.plate}</span>
              <input value={vehiclePlate} onChange={(event) => setVehiclePlate(event.target.value)} autoCapitalize="characters" placeholder="ABC 1234" required />
              {fieldErrors.vehiclePlate ? <span className="err">{fieldErrors.vehiclePlate}</span> : null}
            </label>
            <label className="field">
              <span>{t.model}</span>
              <input value={vehicleModel} onChange={(event) => setVehicleModel(event.target.value)} required />
              {fieldErrors.vehicleModel ? <span className="err">{fieldErrors.vehicleModel}</span> : null}
            </label>
            <label className="field span-2">
              <span>{t.color}</span>
              <input value={vehicleColor} onChange={(event) => setVehicleColor(event.target.value)} required />
              {fieldErrors.vehicleColor ? <span className="err">{fieldErrors.vehicleColor}</span> : null}
            </label>
            <label className="field">
              <span>{t.startDate}</span>
              <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
              {fieldErrors.startDate ? <span className="err">{fieldErrors.startDate}</span> : null}
            </label>
            <label className="field">
              <span>{t.endDate}</span>
              <input type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} required />
              {fieldErrors.endDate ? <span className="err">{fieldErrors.endDate}</span> : null}
            </label>
          </div>
        </section>
        <section className="step">
          <h3 className="step-title">
            <span className="step-no">3</span>
            <span className="step-copy">
              {t.documents}
              <p>{t.docsDesc}</p>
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
          <button type="submit" className="btn btn-signal" disabled={busy || authPending}>
            {busy ? <Spinner /> : null}
            {busy ? t.submitting : user ? t.submit : t.signInToSubmit}
          </button>
        </div>
      </form>
      <aside className="apply-side">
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
            <span>Bank Islam</span>
            <strong>12261010006588</strong>
          </div>
        </div>
        <p className="side-card">{t.keepNote}</p>
      </aside>
    </section>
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
      <span className="drop-mark" aria-hidden="true">{file ? "✓" : "↑"}</span>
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
        <p className="permit-plate">{plate || "ABC 1234"}</p>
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
