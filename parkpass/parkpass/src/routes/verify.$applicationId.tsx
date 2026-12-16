import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { RequireAuth, RequireStaff } from "@/components/app-shell";
import { LoadingBlock } from "@/components/spinner";
import { checkPermit, type PermitCheck, type PermitCheckStatus } from "@/lib/parkpass/api";
import { uiDate, useI18n, type Copy } from "@/lib/parkpass/i18n";
import { pageMeta } from "@/lib/parkpass/schema";
import { Plate } from "@/components/plate";

export const Route = createFileRoute("/verify/$applicationId")({
  head: () => pageMeta("Permit check — Laman ASiD", "Staff check of a Laman ASiD parking permit."),
  component: VerifyRoute,
});

function VerifyRoute() {
  return (
    <RequireAuth>
      <RequireStaff>
        <VerifyPage />
      </RequireStaff>
    </RequireAuth>
  );
}

function verdict(status: PermitCheckStatus, t: Copy): string {
  switch (status) {
    case "valid":
      return t.verifyValid;
    case "not_started":
      return t.verifyNotStarted;
    case "expired":
      return t.verifyExpired;
    case "unpaid":
      return t.verifyUnpaid;
    case "not_approved":
      return t.verifyNotApproved;
    default:
      return t.verifyNotFound;
  }
}

function VerifyPage() {
  const { applicationId } = Route.useParams();
  const { t } = useI18n();
  const [result, setResult] = useState<PermitCheck | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancel = false;
    checkPermit({ data: { id: applicationId } })
      .then((value) => {
        if (!cancel) setResult(value);
      })
      .catch(() => {
        if (!cancel) setFailed(true);
      });
    return () => {
      cancel = true;
    };
  }, [applicationId]);

  if (failed) {
    return (
      <section className="empty">
        <h2>{t.verifyTitle}</h2>
        <p>{t.genericError}</p>
      </section>
    );
  }
  if (!result) return <LoadingBlock label={t.checking} />;

  const ok = result.status === "valid";
  return (
    <section className="stack verify-page">
      <div className={ok ? "verify-banner is-ok" : "verify-banner is-bad"} role="status">
        <span className="verify-mark" aria-hidden="true">
          {ok ? <Check size={30} strokeWidth={3} /> : <X size={30} strokeWidth={3} />}
        </span>
        <div>
          <p className="kicker">{t.verifyTitle}</p>
          <h1>{verdict(result.status, t)}</h1>
          {result.status !== "not_found" ? <p>{t.verifyCheckPlate}</p> : null}
        </div>
      </div>
      {result.status !== "not_found" ? (
        <div className="permit verify-permit">
          <p className="permit-k">{t.plate}</p>
          <p className="permit-plate"><Plate value={result.vehiclePlate} size="lg" /></p>
          <dl>
            <div className="wide">
              <dt>{t.permitHolder}</dt>
              <dd>{result.fullName || "—"}</dd>
            </div>
            <div className="wide">
              <dt>{t.permitVehicle}</dt>
              <dd>{[result.vehicleColor, result.vehicleModel].filter(Boolean).join(" ") || "—"}</dd>
            </div>
            <div className="wide">
              <dt>{t.permitBay}</dt>
              <dd>{result.bay || "—"}</dd>
            </div>
            <div>
              <dt>{t.permitValidFrom}</dt>
              <dd>{uiDate(result.startDate, t)}</dd>
            </div>
            <div>
              <dt>{t.permitValidUntil}</dt>
              <dd>{uiDate(result.endDate, t)}</dd>
            </div>
          </dl>
        </div>
      ) : null}
      <p className="muted">{t.verifyToday(uiDate(result.today, t))}</p>
      <Link to="/gate" className="btn btn-ghost">
        {t.verifyOpenGate}
      </Link>
    </section>
  );
}
