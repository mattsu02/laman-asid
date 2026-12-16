import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { RequireAuth, useMe } from "@/components/app-shell";
import { NiagaStamp } from "@/components/niaga/bits";
import { Plate } from "@/components/plate";
import { Spinner } from "@/components/spinner";
import { StatusStamp } from "@/components/status-stamp";
import { listMyApplications, type MyApplication } from "@/lib/parkpass/api";
import { statusText, uiDate, useI18n } from "@/lib/parkpass/i18n";
import { pageMeta } from "@/lib/parkpass/schema";
import { listMyNiaga, type NiagaSummary } from "@/lib/niaga/api";
import { formatShortRange } from "@/lib/niaga/dates";
import { useNiagaCopy } from "@/lib/niaga/i18n";

export const Route = createFileRoute("/laman")({
  head: () =>
    pageMeta(
      "Laman saya — Laman ASiD",
      "Your parking permits and trading lot applications in one place.",
    ),
  component: () => (
    <RequireAuth>
      <MyPage />
    </RequireAuth>
  ),
});

function MyPage() {
  const { user } = useMe();
  const { t, lang } = useI18n();
  const { n } = useNiagaCopy();
  const ms = lang === "ms";
  const [parking, setParking] = useState<MyApplication[] | null>(null);
  const [niaga, setNiaga] = useState<NiagaSummary[] | null>(null);
  const [failed, setFailed] = useState({ parking: false, niaga: false });

  useEffect(() => {
    let cancel = false;
    listMyApplications()
      .then((result) => !cancel && setParking(result.applications))
      .catch(() => {
        if (cancel) return;
        setParking([]);
        setFailed((f) => ({ ...f, parking: true }));
      });
    listMyNiaga()
      .then((rows) => !cancel && setNiaga(rows))
      .catch(() => {
        if (cancel) return;
        setNiaga([]);
        setFailed((f) => ({ ...f, niaga: true }));
      });
    return () => {
      cancel = true;
    };
  }, []);

  const permit =
    parking?.find((row) => row.status === "accepted") ??
    parking?.find((row) => row.status === "pending") ??
    null;
  const daysLeft = permit?.status === "accepted" ? daysUntil(permit.endDate) : null;

  return (
    <section className="stack my-page">
      <header className="rise r1">
        <h1>{ms ? "Laman saya" : "My page"}</h1>
        {user?.primaryEmail ? <p className="muted">{user.primaryEmail}</p> : null}
      </header>

      {permit && daysLeft !== null && daysLeft <= 14 && daysLeft >= 0 ? (
        <section className="todo rise r2" aria-labelledby="todo-title">
          <div>
            <h2 id="todo-title">
              {ms
                ? `Permit parkir anda tamat dalam ${daysLeft} hari`
                : `Your parking permit ends in ${daysLeft} days`}
            </h2>
            <p>
              {ms
                ? `Mohon semula sebelum ${uiDate(permit.endDate, t)} jika anda masih memerlukan petak.`
                : `Apply again before ${uiDate(permit.endDate, t)} if you still need a bay.`}
            </p>
          </div>
          <Link to="/parkir" className="btn btn-signal">
            {ms ? "Mohon semula" : "Apply again"}
          </Link>
        </section>
      ) : null}

      <div className="module-grid">
        <section className="module-card is-parkir rise r3" aria-labelledby="parkir-title">
          <div className="module-card-head">
            <h2 id="parkir-title">{ms ? "Parkir" : "Parking"}</h2>
            <Link to="/parkir">{ms ? "Mohon permit baharu" : "Apply for a new permit"}</Link>
          </div>
          <div className="module-card-body">
            {parking === null ? (
              <Spinner />
            ) : failed.parking ? (
              <p className="muted">{t.loadAppsFail}</p>
            ) : permit ? (
              <>
                <div className="permit-bay">
                  <div className="permit-bay-top">
                    <div>
                      <span className="permit-label">{ms ? "Petak" : "Bay"}</span>
                      <span className="permit-code">
                        {permit.bayAssigned ? permit.slotCode : "—"}
                      </span>
                    </div>
                    <StatusStamp status={permit.status} label={statusText(permit.status, t)} />
                  </div>
                  <div className="permit-facts">
                    <div>
                      <span className="permit-label">{ms ? "Kenderaan" : "Vehicle"}</span>
                      <Plate value={permit.vehiclePlate} />
                    </div>
                    <div>
                      <span className="permit-label">{ms ? "Zon" : "Zone"}</span>
                      {permit.dormName}, {permit.zoneName}
                    </div>
                    <div>
                      <span className="permit-label">{ms ? "Sah hingga" : "Valid until"}</span>
                      {uiDate(permit.endDate, t)}
                    </div>
                  </div>
                </div>
                <Link to="/applications">
                  {ms ? "Lihat permit digital dan sejarah" : "See the digital permit and history"}
                </Link>
              </>
            ) : (
              <div className="module-empty">
                <p>{ms ? "Tiada permit parkir aktif." : "No active parking permit."}</p>
                <Link to="/parkir" className="btn btn-signal">
                  {ms ? "Mohon permit parkir" : "Apply for a parking permit"}
                </Link>
              </div>
            )}
          </div>
        </section>

        <section
          className="module-card is-niaga rise r4"
          aria-labelledby="niaga-title"
          data-module="niaga"
        >
          <div className="module-card-head">
            <h2 id="niaga-title">Ruang Niaga</h2>
            <Link to="/niaga/apply">{n.applyCta}</Link>
          </div>
          {niaga === null ? (
            <div className="module-card-body">
              <Spinner />
            </div>
          ) : failed.niaga ? (
            <div className="module-card-body">
              <p className="muted">{n.loadFail}</p>
            </div>
          ) : niaga.length === 0 ? (
            <div className="module-card-body module-empty">
              <p>{n.myEmpty}</p>
              <Link to="/niaga/apply" className="btn btn-signal">
                {n.applyCta}
              </Link>
            </div>
          ) : (
            <ul className="niaga-mini">
              {niaga.slice(0, 4).map((row) => (
                <li key={row.id}>
                  <div>
                    <Link to="/niaga/$id" params={{ id: row.id }} className="niaga-mini-name">
                      {row.businessName}
                    </Link>
                    <span className="niaga-mini-meta">
                      <span className="mono">{row.refNo}</span>
                      {row.lot
                        ? `, ${n.lot(row.lot.number)}, ${n.floor(row.lot.floor)}`
                        : row.preferredFloor
                          ? `, ${n.floor(row.preferredFloor)}`
                          : ""}
                      {`, ${formatShortRange(row.startDate, row.endDate, lang)}`}
                    </span>
                  </div>
                  <NiagaStamp status={row.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </section>
  );
}

function daysUntil(iso: string): number {
  const today = new Date();
  const t0 = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const t1 = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  return Math.round((t1 - t0) / 86_400_000);
}
