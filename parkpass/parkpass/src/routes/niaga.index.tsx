import { useEffect, useState } from "react";
import { markNiagaSeen, refreshNavBadges } from "@/lib/nav-badges";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { RequireAuth } from "@/components/app-shell";
import { NiagaStamp, loadError } from "@/components/niaga/bits";
import { Spinner } from "@/components/spinner";
import { useI18n } from "@/lib/parkpass/i18n";
import { pageMeta } from "@/lib/parkpass/schema";
import { listMyNiaga, type NiagaSummary } from "@/lib/niaga/api";
import { formatShortRange } from "@/lib/niaga/dates";
import { useNiagaCopy } from "@/lib/niaga/i18n";

export const Route = createFileRoute("/niaga/")({
  head: () =>
    pageMeta(
      "Ruang Niaga — Laman ASiD",
      "Apply for a short-term trading lot at Pusat Asasi UiTM Dengkil and follow your application.",
    ),
  component: () => (
    <RequireAuth>
      <NiagaHome />
    </RequireAuth>
  ),
});

function NiagaHome() {
  const { n, lang } = useNiagaCopy();
  const { t } = useI18n();
  const [rows, setRows] = useState<NiagaSummary[] | null>(null);
  const [error, setError] = useState<"expired" | "load" | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancel = false;
    setError(null);
    listMyNiaga()
      .then((result) => {
        if (cancel) return;
        setRows(result);
        // Opening My applications reads any new decisions: clear the badge.
        if (result.some((row) => row.status !== "pending")) {
          void markNiagaSeen()
            .then(() => refreshNavBadges())
            .catch(() => {});
        }
      })
      .catch((err: unknown) => {
        if (cancel) return;
        setRows([]);
        setError(loadError(err));
      });
    return () => {
      cancel = true;
    };
  }, [tick]);

  return (
    <section className="stack niaga-home">
      <header className="niaga-head rise r1">
        <div>
          <h1>{n.myTitle}</h1>
          <p className="lede-sm">{n.moduleSub}</p>
        </div>
        <Link to="/niaga/apply" className="btn btn-signal">
          <Plus size={18} aria-hidden="true" />
          {n.applyCta}
        </Link>
      </header>

      {rows === null ? (
        <div className="state-inline" role="status">
          <Spinner />
          {n.loading}
        </div>
      ) : error ? (
        <section className="empty">
          <h2>{error === "expired" ? t.sessionTitle : n.loadFail}</h2>
          {error === "expired" ? (
            <Link to="/login" className="btn btn-signal">
              {t.signIn}
            </Link>
          ) : (
            <button type="button" className="btn btn-signal" onClick={() => setTick((v) => v + 1)}>
              {n.retry}
            </button>
          )}
        </section>
      ) : rows.length === 0 ? (
        <section className="empty niaga-empty rise r2">
          <h2>{n.myEmpty}</h2>
          <p>{n.myEmptyBody}</p>
          <Link to="/niaga/apply" className="btn btn-signal">
            {n.applyCta}
          </Link>
        </section>
      ) : (
        <ul className="niaga-list rise r2">
          {rows.map((row) => (
            <li key={row.id}>
              <Link to="/niaga/$id" params={{ id: row.id }} className="niaga-row">
                <span className="niaga-row-main">
                  <span className="niaga-row-name">{row.businessName}</span>
                  <span className="niaga-row-meta">
                    <span className="mono">{row.refNo}</span>
                    <span>{row.businessType}</span>
                    <span>{formatShortRange(row.startDate, row.endDate, lang)}</span>
                    {row.lot ? (
                      <span>
                        {n.lot(row.lot.number)}, {n.floor(row.lot.floor)}
                      </span>
                    ) : null}
                  </span>
                </span>
                <NiagaStamp status={row.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
