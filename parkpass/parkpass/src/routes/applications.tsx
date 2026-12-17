import { useEffect, useState, useRef } from "react";
import { refreshNavBadges } from "@/lib/nav-badges";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Copy } from "lucide-react";
import { StatusStamp } from "@/components/status-stamp";
import { RequireAuth } from "@/components/app-shell";
import { PermitHistory } from "@/components/permit-history";
import { DigitalPermit } from "@/components/digital-permit";
import { DocButton, DownloadButton, StoredFile } from "@/components/file-bits";
import { Spinner } from "@/components/spinner";
import { listMyApplications, sendReceipt, type MyApplication } from "@/lib/parkpass/api";
import { downloadName, uploadPrivateFile } from "@/lib/parkpass/files";
import { payText, statusText, textOf, uiDate, uiRm, useI18n } from "@/lib/parkpass/i18n";
import type { ApplicationStatus } from "@/lib/parkpass/schema";
import { pageMeta } from "@/lib/parkpass/schema";
import { alertError, alertSuccess } from "@/lib/parkpass/alert";
import { PAYMENT } from "@/lib/parkpass/payment";
import { Plate } from "@/components/plate";

export const Route = createFileRoute("/applications")({
  head: () =>
    pageMeta(
      "My applications — Laman ASiD",
      "Track ongoing, accepted, and rejected parking permits, pay in RM, and download your approval letter.",
    ),
  component: ApplicationsPage,
});

function ApplicationsPage() {
  return (
    <RequireAuth>
      <ApplicationsBody />
    </RequireAuth>
  );
}

function ApplicationsBody() {
  const { t } = useI18n();
  const [rows, setRows] = useState<MyApplication[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTabState] = useState<ApplicationStatus>("pending");
  const pickedTab = useRef(false);
  const setTab = (value: ApplicationStatus) => {
    pickedTab.current = true;
    setTabState(value);
  };
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    listMyApplications()
      .then((result) => {
        if (cancel) return;
        setRows(result.applications);
        setError(null);
        // Open on the tab that needs the student: an accepted permit (to pay or
        // show at the gate) first, then anything under review.
        if (!pickedTab.current) {
          const has = (status: ApplicationStatus) => result.applications.some((row) => row.status === status);
          const first = (["accepted", "pending", "rejected", "ended"] as const).find(has);
          if (first) setTabState(first);
        }
      })
      .catch((err: unknown) => {
        if (cancel) return;
        const message = err instanceof Error ? err.message : "";
        setRows([]);
        setError(message.includes("Unauthorized") ? "expired" : "load");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [tick]);

  if (loading && !rows) {
    return (
      <section className="state-screen" role="status">
        <Spinner size="lg" />
        <p className="kicker">{t.appsKicker}</p>
        <h1>{t.loadingApps}</h1>
      </section>
    );
  }

  if (error && (!rows || rows.length === 0)) {
    return (
      <section className="empty">
        <h2>{error === "expired" ? t.sessionTitle : t.loadAppsFail}</h2>
        <p>{error === "expired" ? t.sessionBody : t.loadAppsFail}</p>
        {error === "expired" ? (
          <Link to="/login" className="btn btn-signal">{t.signIn}</Link>
        ) : (
          <button type="button" className="btn btn-signal" onClick={() => setTick((value) => value + 1)}>
            {t.tryAgain}
          </button>
        )}
      </section>
    );
  }

  const list = rows ?? [];
  const visible = list.filter((row) => row.status === tab);

  return (
    <section className="stack">
      <header>
        <p className="kicker">{t.appsKicker}</p>
        <h1>{t.appsTitle}</h1>
      </header>
      <div className="tabs" role="tablist" aria-label="Application status">
        <TabButton id="pending" label={t.ongoing} count={list.filter((row) => row.status === "pending").length} tab={tab} setTab={setTab} />
        <TabButton id="accepted" label={t.accepted} count={list.filter((row) => row.status === "accepted").length} tab={tab} setTab={setTab} />
        <TabButton id="rejected" label={t.rejected} count={list.filter((row) => row.status === "rejected").length} tab={tab} setTab={setTab} />
        <TabButton id="ended" label={t.ended} count={list.filter((row) => row.status === "ended").length} tab={tab} setTab={setTab} />
      </div>
      {list.length === 0 ? (
        <section className="empty">
          <h2>{t.noneYet}</h2>
          <p>{t.noneYetBody}</p>
          <Link to="/parkir" className="btn btn-signal">{t.browse}</Link>
        </section>
      ) : visible.length === 0 ? (
        <section className="empty">
          <h2>{t.nothingIn(tab === "pending" ? t.ongoing : statusText(tab, t))}</h2>
          <p>{t.nothingInBody}</p>
        </section>
      ) : (
        <div className="stack">
          {visible.map((row) => (
            <ApplicationCard key={row.id} row={row} onChange={() => setTick((value) => value + 1)} />
          ))}
        </div>
      )}
    </section>
  );
}

function TabButton({
  id,
  label,
  count,
  tab,
  setTab,
}: {
  id: ApplicationStatus;
  label: string;
  count: number;
  tab: string;
  setTab: (value: ApplicationStatus) => void;
}) {
  return (
    <button type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => setTab(id)}>
      {label}
      <span className="tab-count">{count}</span>
    </button>
  );
}

function ApplicationCard({
  row,
  onChange,
}: {
  row: MyApplication;
  onChange: () => void;
}) {
  const { t, lang } = useI18n();
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const canPay = row.paymentAmount !== null && row.paymentStatus !== "paid";
  const permitLive = row.status === "accepted" && row.paymentStatus === "paid" && !row.purgedAt;

  async function copyAccount() {
    try {
      await navigator.clipboard.writeText(PAYMENT.accountNumber);
    } catch {
      const field = document.createElement("textarea");
      field.value = PAYMENT.accountNumber;
      document.body.appendChild(field);
      field.select();
      document.execCommand("copy");
      field.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  async function submitReceipt() {
    if (!receipt) {
      setMessage(t.receiptMissing);
      void alertError(t.receiptMissingTitle, t.receiptMissing);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const receiptPath = await uploadPrivateFile(receipt, "receipt");
      const result = await sendReceipt({ data: { applicationId: row.id, receiptPath } });
      if (!result.ok) {
        setMessage(textOf(lang, result.message));
        void alertError(t.receiptNotSent, textOf(lang, result.message));
        return;
      }
      setReceipt(null);
      void refreshNavBadges();
      await alertSuccess(t.receiptSent, t.receiptSentBody);
      onChange();
    } catch (err) {
      const text = err instanceof Error ? err.message : t.uploadFailed;
      setMessage(textOf(lang, text));
      void alertError(t.receiptNotSent, textOf(lang, text));
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="app-card stack">
      <div className="spread">
        <h3>
          {row.paymentStatus === "paid" && row.slotCode
            ? `${row.zoneName} · ${row.slotCode}`
            : row.status === "accepted" && row.bayAssigned
              ? t.bayReserved
              : t.bayNone}
        </h3>
        <StatusStamp status={row.status} label={statusText(row.status, t)} />
      </div>
      {row.purgedAt ? <p className="notice">{t.purgedNotice}</p> : null}
      {row.status === "rejected" && row.rejectReason ? (
        <div className="reject-reason">
          <strong>{t.reasonFromStaff}</strong>
          <p>{row.rejectReason}</p>
        </div>
      ) : null}
      {permitLive ? <DigitalPermit row={row} /> : null}
      {permitLive ? null : (
        <>
          <p className="meta-line">
            <Plate value={row.vehiclePlate} />
            <span>{[row.vehicleColor, row.vehicleModel].filter(Boolean).join(" ")}</span>
          </p>
          <p className="meta-line">{t.fromTo(uiDate(row.startDate, t), uiDate(row.endDate, t), row.fullName)}</p>
        </>
      )}
      <div className="stack">
        {row.licencePath ? (
          <StoredFile path={row.licencePath} label={t.licence} filename={downloadName(row.licencePath, "driving-licence")} />
        ) : null}
        {row.insurancePath ? (
          <StoredFile path={row.insurancePath} label={t.insurance} filename={downloadName(row.insurancePath, "vehicle-insurance")} />
        ) : null}
        {row.roadTaxPath ? (
          <StoredFile path={row.roadTaxPath} label={t.roadTax} filename={downloadName(row.roadTaxPath, "road-tax")} />
        ) : null}
        {row.icPath ? (
          <StoredFile path={row.icPath} label={t.ic} filename={downloadName(row.icPath, "identification-card")} />
        ) : null}
      </div>
      {row.status === "accepted" ? (
        <div className="stack">
          <p className="meta-line">
            {t.payment} {uiRm(row.paymentAmount, t)} · <span className={`pay-status pay-${row.paymentStatus}`}>{payText(row.paymentStatus, t)}</span>
          </p>
          {row.paymentStatus !== "paid" ? (
            <p className="notice">{t.letterHidden}</p>
          ) : null}
          {row.paymentStatus !== "paid" ? (
            <div className="pay-account">
              <p className="kicker">{t.payInto}</p>
              <p><span className="pay-label">{t.bank}</span> {PAYMENT.bankName}</p>
              <p><span className="pay-label">{t.accountName}</span> {PAYMENT.accountName}</p>
              <p className="acct-row">
                <span>
                  <span className="pay-label">{t.accountNumber}</span>
                  <strong className="acct-no">{PAYMENT.accountNumber}</strong>
                </span>
                <button type="button" className="btn btn-ghost" onClick={() => void copyAccount()}>
                  {copied ? <CheckCircle2 size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
                  {copied ? t.copied : t.copy}
                </button>
              </p>
            </div>
          ) : null}
          {row.paymentStatus !== "paid" ? (
            <div className="stack">
              {row.paymentAmount === null ? (
                <p className="muted">{t.amountLater}</p>
              ) : (
                <p className="muted">{t.transferThen}</p>
              )}
              <label className="field">
                <span>{t.receipt}</span>
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  disabled={!canPay || busy}
                  onChange={(event) => setReceipt(event.target.files?.[0] ?? null)}
                />
              </label>
              <button type="button" className="btn btn-signal" disabled={!canPay || busy || !receipt} onClick={() => void submitReceipt()}>
                {busy ? <Spinner /> : null}
                {busy ? t.uploading : t.submitReceipt}
              </button>
            </div>
          ) : null}
          {row.receiptPath ? <DocButton path={row.receiptPath} label={t.viewReceipt} /> : null}
          {row.paymentStatus === "paid" ? (
            row.letterPath ? (
              <div className="doc-list">
                <DocButton path={row.letterPath} label={t.viewLetter} />
                <DownloadButton path={row.letterPath} filename="parkpass-approval-letter.pdf" label={t.downloadPdf} />
              </div>
            ) : (
              <p className="muted">{t.letterLater}</p>
            )
          ) : null}
        </div>
      ) : null}
      <PermitHistory events={row.events} />
      {message ? <p className={message === "Slot not available" || message === "Petak tidak tersedia" ? "notice" : "err"}>{message}</p> : null}
    </article>
  );
}
