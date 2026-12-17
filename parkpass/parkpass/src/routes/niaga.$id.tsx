import { useEffect, useMemo, useState } from "react";
import { markNiagaSeen, refreshNavBadges } from "@/lib/nav-badges";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Check, Printer, X } from "lucide-react";
import { RequireAuth } from "@/components/app-shell";
import { NiagaStamp, loadError, rm } from "@/components/niaga/bits";
import { defaultLetterFields, usePrintLetter } from "@/components/niaga/letter";
import { FloorPlan, type LotView } from "@/components/niaga/lot-plan";
import { Plate } from "@/components/plate";
import { Spinner } from "@/components/spinner";
import { useI18n } from "@/lib/parkpass/i18n";
import { pageMeta } from "@/lib/parkpass/schema";
import { getMyNiaga, type NiagaApplication } from "@/lib/niaga/api";
import { formatShort, formatShortRange } from "@/lib/niaga/dates";
import { useNiagaCopy } from "@/lib/niaga/i18n";
import { daysBetween, rentalFee } from "@/lib/niaga/schema";

export const Route = createFileRoute("/niaga/$id")({
  head: () => pageMeta("Status permohonan — Ruang Niaga", "Follow your trading lot application."),
  component: () => (
    <RequireAuth>
      <StatusPage />
    </RequireAuth>
  ),
});

function StatusPage() {
  const { id } = Route.useParams();
  const { n, lang } = useNiagaCopy();
  const { t } = useI18n();
  const [app, setApp] = useState<NiagaApplication | null | undefined>(undefined);
  const [error, setError] = useState<"expired" | "load" | null>(null);
  const { print, layer } = usePrintLetter();

  useEffect(() => {
    let cancel = false;
    getMyNiaga({ data: { id } })
      .then((row) => {
        if (cancel) return;
        setApp(row);
        if (row && row.status !== "pending") {
          void markNiagaSeen()
            .then(() => refreshNavBadges())
            .catch(() => {});
        }
      })
      .catch((err: unknown) => {
        if (cancel) return;
        setApp(null);
        setError(loadError(err));
      });
    return () => {
      cancel = true;
    };
  }, [id]);

  const lots = useMemo(() => {
    const map = new Map<string, LotView>();
    if (app?.lot) {
      map.set(app.lot.id, {
        id: app.lot.id,
        number: app.lot.number,
        tone: "mine",
        label: `${n.yourLot}: ${n.lot(app.lot.number)}`,
      });
    }
    return map;
  }, [app, n]);

  if (app === undefined) {
    return (
      <section className="state-screen" role="status">
        <Spinner size="lg" />
        <h1>{n.loading}</h1>
      </section>
    );
  }
  if (app === null) {
    return (
      <section className="empty">
        <h2>{error === "expired" ? t.sessionTitle : error ? n.loadFail : n.notFound}</h2>
        {error === "expired" ? (
          <Link to="/login" className="btn btn-signal">
            {t.signIn}
          </Link>
        ) : (
          <Link to="/niaga" className="btn btn-signal">
            {n.navMine}
          </Link>
        )}
      </section>
    );
  }

  const days = daysBetween(app.startDate, app.endDate);
  const fee = rentalFee(app.dailyRate, app.lotCount, days);
  const approved = app.status === "approved";
  const rejected = app.status === "rejected";

  const shown = app.events.filter((e) => n.ev[e.action]);
  const future: string[] = [];
  if (app.status === "pending") future.push(n.reviewing, n.decision);
  if (approved && app.startDate >= new Date().toISOString().slice(0, 10))
    future.push(n.startTrading);

  return (
    <section className="stack niaga-status">
      {layer}
      <header className="status-head rise r1">
        <p className="crumbs">
          <Link to="/niaga">{n.myTitle}</Link>{" "}
          <span>
            / <span className="mono">{app.refNo}</span>
          </span>
        </p>
        <div className="status-title">
          <h1>{app.businessName}</h1>
          <NiagaStamp status={app.status} />
        </div>
      </header>

      <div className="status-grid">
        <div className="status-main">
          {!rejected ? (
            <section className="card rise r2" aria-labelledby="lot-title">
              <div className="lot-head">
                <div>
                  <h2 id="lot-title">{n.yourLot}</h2>
                  <p className="muted">
                    {app.lot ? `${n.floor(app.lot.floor)}, ${n.lotSize}` : n.lotPending}
                  </p>
                </div>
                {app.lot ? (
                  <div className="lot-big">
                    <span>{n.lotWord}</span>
                    <b>{app.lot.number}</b>
                  </div>
                ) : null}
              </div>
              {app.lot ? (
                <>
                  <div className="plan-frame">
                    <FloorPlan floor={app.lot.floor} lots={lots} compact />
                  </div>
                  <p className="muted small">{n.lotPlanNote}</p>
                </>
              ) : null}
            </section>
          ) : (
            <section className="card card-stop rise r2" aria-labelledby="no-title">
              <h2 id="no-title">{n.status.rejected}</h2>
              {app.adminRemarks ? <p>{app.adminRemarks}</p> : null}
              <p className="muted">{n.rejectedNext}</p>
              <Link to="/niaga/apply" className="btn btn-signal">
                {n.applyCta}
              </Link>
            </section>
          )}

          <section className="card rise r3" aria-labelledby="track-title">
            <h2 id="track-title">{n.journey}</h2>
            <ol className="track">
              {shown.map((e, i) => (
                <li
                  key={`${e.action}-${e.at}-${i}`}
                  className={e.action === "rejected" ? "is-stop" : "is-done"}
                  style={{ animationDelay: `${0.35 + i * 0.12}s` }}
                >
                  <span className="track-dot" aria-hidden="true">
                    {e.action === "rejected" ? (
                      <X size={12} strokeWidth={3.5} />
                    ) : (
                      <Check size={12} strokeWidth={3.5} />
                    )}
                  </span>
                  <div>
                    <strong>{n.ev[e.action]}</strong>
                    <span className="muted">{formatShort(e.at.slice(0, 10), lang)}</span>
                  </div>
                </li>
              ))}
              {future.map((label, i) => (
                <li key={label} className={i === 0 ? "is-now" : "is-later"}>
                  <span className={`track-dot${i === 0 ? " pulse" : ""}`} aria-hidden="true" />
                  <div>
                    <strong>{label}</strong>
                    <span className="muted">
                      {i === 0 && app.status === "pending"
                        ? n.inProgress
                        : label === n.startTrading
                          ? formatShort(app.startDate, lang)
                          : ""}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="status-side">
          {!rejected ? (
            <section
              className={`letter-card rise r2${approved ? "" : " is-waiting"}`}
              aria-labelledby="letter-title"
            >
              <h2 id="letter-title">{n.letter}</h2>
              <p>{approved ? n.letterBody : n.letterNotReady}</p>
              {approved ? (
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={() => print(app, defaultLetterFields(app), "pakej")}
                >
                  <Printer size={18} aria-hidden="true" />
                  {n.printLetter}
                </button>
              ) : null}
            </section>
          ) : null}
          <section className="card rise r3" aria-labelledby="facts-title">
            <h2 id="facts-title" className="h-sm">
              {n.details}
            </h2>
            <dl className="facts-dl">
              <dt>{n.dates}</dt>
              <dd>{formatShortRange(app.startDate, app.endDate, lang)}</dd>
              <dt>{n.hours}</dt>
              <dd>{app.operatingHours}</dd>
              <dt>{n.category}</dt>
              <dd>{app.businessType}</dd>
              <dt>{n.rent}</dt>
              <dd className="strong">{rm(fee)}</dd>
              <dt>{n.workers}</dt>
              <dd>{n.workersCount(app.workers.length)}</dd>
              {app.vehicles.length > 0 ? (
                <>
                  <dt>{n.vehiclesLabel}</dt>
                  <dd className="plates">
                    {app.vehicles.map((v) => (
                      <Plate key={v.plate} value={v.plate} />
                    ))}
                  </dd>
                </>
              ) : null}
            </dl>
            {app.adminRemarks && !rejected ? (
              <div className="remarks">
                <strong>{n.remarks}</strong>
                <p>{app.adminRemarks}</p>
              </div>
            ) : null}
          </section>
        </aside>
      </div>
    </section>
  );
}
