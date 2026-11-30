import { useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { useMe } from "@/components/app-shell";
import { Spinner } from "@/components/spinner";
import { submitApplication } from "@/lib/parkpass/api";
import { uploadPrivateFile } from "@/lib/parkpass/files";
import { stashNext } from "@/lib/parkpass/next-path";
import { applicationFieldsSchema } from "@/lib/parkpass/schema";
import { rentalQuote } from "@/lib/parkpass/format";
import { alertError, alertSuccess } from "@/lib/parkpass/alert";

export function ApplyForm() {
  const router = useRouter();
  const { user, authPending } = useMe();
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
        if (key && !errors[key]) errors[key] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    if (!licence || !insurance || !roadTax || !ic) {
      setNotice("Upload your driving licence, vehicle insurance, road tax, and identification card.");
      void alertError("Documents missing", "Upload your driving licence, vehicle insurance, road tax, and identification card.");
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
        setNotice(result.message);
        void alertError("Application not sent", result.message);
        return;
      }
      await alertSuccess("Application sent", "Staff will review it and assign a bay.");
      await router.navigate({ to: "/applications" });
    } catch (err) {
      const text = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      setNotice(text);
      void alertError("Application not sent", text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ticket stack" onSubmit={onSubmit}>
      <p className="kicker">Permit application</p>
      <h2>Apply for a bay</h2>
      <p className="lede">Staff assign the parking spot. Tell them the dates you need the stall, from the start date through the end date.</p>
      <p className="next-note">Documents must be a PDF or image, 10MB or smaller. If the permit is accepted, transfer the RM amount to Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil (Bank Islam 12261010006588) and upload the receipt.</p>
      {!authPending && !user ? <p className="notice">Sign in to submit. Your details stay on this page until you do.</p> : null}
      {notice ? <p className="err">{notice}</p> : null}
      <section className="step">
        <h3 className="step-title"><span className="step-no">01</span> Driver</h3>
        <div className="form-grid two">
          <label className="field">
            <span>Full name</span>
            <input value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" required />
            {fieldErrors.fullName ? <span className="err">{fieldErrors.fullName}</span> : null}
          </label>
          <label className="field">
            <span>Phone number</span>
            <input value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" inputMode="tel" required />
            {fieldErrors.phone ? <span className="err">{fieldErrors.phone}</span> : null}
          </label>
          <label className="field span-2">
            <span>Address</span>
            <textarea value={address} onChange={(event) => setAddress(event.target.value)} required />
            {fieldErrors.address ? <span className="err">{fieldErrors.address}</span> : null}
          </label>
        </div>
      </section>
      <section className="step">
        <h3 className="step-title"><span className="step-no">02</span> Vehicle and dates</h3>
        <div className="form-grid two">
          <label className="field">
            <span>Vehicle plate</span>
            <input value={vehiclePlate} onChange={(event) => setVehiclePlate(event.target.value)} autoCapitalize="characters" required />
            {fieldErrors.vehiclePlate ? <span className="err">{fieldErrors.vehiclePlate}</span> : null}
          </label>
          <label className="field">
            <span>Vehicle model</span>
            <input value={vehicleModel} onChange={(event) => setVehicleModel(event.target.value)} required />
            {fieldErrors.vehicleModel ? <span className="err">{fieldErrors.vehicleModel}</span> : null}
          </label>
          <label className="field">
            <span>Vehicle color</span>
            <input value={vehicleColor} onChange={(event) => setVehicleColor(event.target.value)} required />
            {fieldErrors.vehicleColor ? <span className="err">{fieldErrors.vehicleColor}</span> : null}
          </label>
          <label className="field">
            <span>Start date</span>
            <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
            {fieldErrors.startDate ? <span className="err">{fieldErrors.startDate}</span> : null}
          </label>
          <label className="field">
            <span>End date</span>
            <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} required />
            {fieldErrors.endDate ? <span className="err">{fieldErrors.endDate}</span> : null}
          </label>
        </div>
        {(() => {
          const quote = rentalQuote(startDate, endDate);
          return quote ? (
            <p className="hint">RM80 per 30 days, counting both dates. {quote.days} days comes to RM {quote.amount}. Staff can adjust this.</p>
          ) : null;
        })()}
      </section>
      <section className="step">
        <h3 className="step-title"><span className="step-no">03</span> Documents</h3>
        <div className="form-grid two">
          <FileField label="Driving licence" file={licence} onFile={setLicence} />
          <FileField label="Vehicle insurance" file={insurance} onFile={setInsurance} />
          <FileField label="Road tax" file={roadTax} onFile={setRoadTax} />
          <FileField label="Identification card (IC)" file={ic} onFile={setIc} />
        </div>
      </section>
      <button type="submit" className="btn btn-signal" disabled={busy || authPending}>
        {busy ? <Spinner /> : null}
        {busy ? "Submitting…" : user ? "Submit application" : "Sign in to submit"}
      </button>
    </form>
  );
}

function FileField({
  label,
  file,
  onFile,
}: {
  label: string;
  file: File | null;
  onFile: (file: File | null) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        onChange={(event) => onFile(event.target.files?.[0] ?? null)}
        required
      />
      {file ? <span className="muted">{file.name}</span> : null}
    </label>
  );
}
