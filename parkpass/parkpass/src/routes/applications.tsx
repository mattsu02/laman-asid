import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { RequireAuth } from "@/components/app-shell";
import { PermitHistory } from "@/components/permit-history";
import { DocButton, DownloadButton, StoredFile } from "@/components/file-bits";
import { Spinner } from "@/components/spinner";
import { listMyApplications, sendReceipt, type MyApplication } from "@/lib/parkpass/api";
import { downloadName, uploadPrivateFile } from "@/lib/parkpass/files";
import { formatDate, formatRm, paymentLabel, statusLabel } from "@/lib/parkpass/format";
import type { ApplicationStatus } from "@/lib/parkpass/schema";
import { pageMeta } from "@/lib/parkpass/schema";
import { alertError, alertSuccess } from "@/lib/parkpass/alert";

export const Route = createFileRoute("/applications")({
  head: () =>
    pageMeta(
      "My applications — ParkPass",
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
  const [rows, setRows] = useState<MyApplication[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<ApplicationStatus>("pending");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    listMyApplications()
      .then((result) => {
        if (cancel) return;
        setRows(result.applications);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancel) return;
        const message = err instanceof Error ? err.message : "";
        setRows([]);
        setError(
          message.includes("Unauthorized")
            ? "Your session expired. Sign in again to continue."
            : "We couldn't load your applications.",
        );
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
        <p className="kicker">Your permits</p>
        <h1>Loading applications</h1>
      </section>
    );
  }

  if (error && (!rows || rows.length === 0)) {
    return (
      <section className="empty">
        <h2>{error.includes("session") ? "Session expired" : "Couldn't load applications"}</h2>
        <p>{error}</p>
        {error.includes("session") ? (
          <Link to="/login" className="btn btn-signal">Sign in</Link>
        ) : (
          <button type="button" className="btn btn-signal" onClick={() => setTick((value) => value + 1)}>
            Try again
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
        <p className="kicker">Your permits</p>
        <h1>My applications</h1>
      </header>
      <div className="tabs" role="tablist" aria-label="Application status">
        <TabButton id="pending" label="Ongoing" count={list.filter((row) => row.status === "pending").length} tab={tab} setTab={setTab} />
        <TabButton id="accepted" label="Accepted" count={list.filter((row) => row.status === "accepted").length} tab={tab} setTab={setTab} />
        <TabButton id="rejected" label="Rejected" count={list.filter((row) => row.status === "rejected").length} tab={tab} setTab={setTab} />
        <TabButton id="ended" label="Ended" count={list.filter((row) => row.status === "ended").length} tab={tab} setTab={setTab} />
      </div>
      {list.length === 0 ? (
        <section className="empty">
          <h2>No applications yet</h2>
          <p>Open bays are painted yellow on the lot map. Pick one to start a permit.</p>
          <Link to="/" className="btn btn-signal">Browse bays</Link>
        </section>
      ) : visible.length === 0 ? (
        <section className="empty">
          <h2>Nothing in {tab === "pending" ? "ongoing" : tab}</h2>
          <p>Applications you submit will land in the matching tab.</p>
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
      {label} ({count})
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
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const canPay = row.paymentAmount !== null && row.paymentStatus !== "paid";

  async function submitReceipt() {
    if (!receipt) {
      setMessage("Choose a receipt image or PDF.");
      void alertError("Receipt missing", "Choose a receipt image or PDF.");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const receiptPath = await uploadPrivateFile(receipt, "receipt");
      const result = await sendReceipt({ data: { applicationId: row.id, receiptPath } });
      if (!result.ok) {
        setMessage(result.message);
        void alertError("Receipt not sent", result.message);
        return;
      }
      setReceipt(null);
      await alertSuccess("Receipt sent", "Staff will check the payment.");
      onChange();
    } catch (err) {
      const text = err instanceof Error ? err.message : "Upload failed";
      setMessage(text);
      void alertError("Receipt not sent", text);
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
              ? "Bay reserved"
              : "Bay not assigned yet"}
        </h3>
        <span className={row.status === "rejected" || row.status === "ended" ? "stamp stamp-cone" : "stamp"}>{statusLabel(row.status)}</span>
      </div>
      <PermitHistory events={row.events} />
      <p className="meta-line">
        {row.vehiclePlate} · {row.vehicleModel} · {row.vehicleColor}
      </p>
      <p className="meta-line">From {formatDate(row.startDate)} to {formatDate(row.endDate)} · {row.fullName}</p>
      <div className="stack">
        {row.licencePath ? (
          <StoredFile path={row.licencePath} label="licence" filename={downloadName(row.licencePath, "driving-licence")} />
        ) : null}
        {row.insurancePath ? (
          <StoredFile path={row.insurancePath} label="insurance" filename={downloadName(row.insurancePath, "vehicle-insurance")} />
        ) : null}
        {row.roadTaxPath ? (
          <StoredFile path={row.roadTaxPath} label="road tax" filename={downloadName(row.roadTaxPath, "road-tax")} />
        ) : null}
        {row.icPath ? (
          <StoredFile path={row.icPath} label="identification card" filename={downloadName(row.icPath, "identification-card")} />
        ) : null}
      </div>
      {row.status === "accepted" ? (
        <div className="stack">
          <p className="meta-line">
            Payment {formatRm(row.paymentAmount)} · <span className={`pay-status pay-${row.paymentStatus}`}>{paymentLabel(row.paymentStatus)}</span>
          </p>
          {row.paymentStatus !== "paid" ? (
            <p className="notice">The approval letter is not issued until staff confirm this payment. The bay stays hidden until then.</p>
          ) : null}
          <div className="pay-account">
            <p className="kicker">Pay into this account</p>
            <p><span className="pay-label">Bank</span> Bank Islam Malaysia Berhad</p>
            <p><span className="pay-label">Account name</span> Akaun Amanah UiTM Cawangan Selangor Kampus Dengkil</p>
            <p><span className="pay-label">Account number</span> <strong className="acct-no">12261010006588</strong></p>
          </div>
          {row.paymentStatus !== "paid" ? (
            <div className="stack">
              {row.paymentAmount === null ? (
                <p className="muted">Amount not set yet. You can upload a receipt once staff set the amount.</p>
              ) : (
                <p className="muted">Transfer the amount above, then upload the receipt.</p>
              )}
              <label className="field">
                <span>Payment receipt</span>
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  disabled={!canPay || busy}
                  onChange={(event) => setReceipt(event.target.files?.[0] ?? null)}
                />
              </label>
              <button type="button" className="btn btn-signal" disabled={!canPay || busy || !receipt} onClick={() => void submitReceipt()}>
                {busy ? <Spinner /> : null}
                {busy ? "Uploading…" : "Submit receipt"}
              </button>
            </div>
          ) : null}
          {row.receiptPath ? <DocButton path={row.receiptPath} label="View receipt" /> : null}
          {row.paymentStatus === "paid" ? (
            row.letterPath ? (
              <div className="doc-list">
                <DocButton path={row.letterPath} label="View approval letter" />
                <DownloadButton path={row.letterPath} filename="parkpass-approval-letter.pdf" label="Download PDF" />
              </div>
            ) : (
              <p className="muted">Approval letter not uploaded yet.</p>
            )
          ) : null}
        </div>
      ) : null}
      {message ? <p className={message === "Slot not available" ? "notice" : "err"}>{message}</p> : null}
    </article>
  );
}
