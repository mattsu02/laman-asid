import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth, RequireStaff } from "@/components/app-shell";
import { LoadingBlock } from "@/components/spinner";
import { listGatePermits, type GatePermit } from "@/lib/parkpass/api";
import { deliverFile } from "@/lib/parkpass/files";
import { formatDate } from "@/lib/parkpass/format";
import { pageMeta } from "@/lib/parkpass/schema";
import { useI18n } from "@/lib/parkpass/i18n";
import { Plate } from "@/components/plate";

export const Route = createFileRoute("/gate")({
  head: () =>
    pageMeta(
      "Gate list — Laman ASiD",
      "Paid parking permits currently allowed through the barrier: name, plate, bay, and end date.",
    ),
  component: GateRoute,
});

function GateRoute() {
  return (
    <RequireAuth>
      <RequireStaff>
        <GatePage />
      </RequireStaff>
    </RequireAuth>
  );
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function GatePage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<GatePermit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancel = false;
    listGatePermits()
      .then((result) => {
        if (!cancel) {
          setRows(result.permits);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancel) setError("load");
      });
    return () => {
      cancel = true;
    };
  }, [tick]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!rows) return [];
    if (!q) return rows;
    return rows.filter((row) =>
      `${row.fullName} ${row.vehiclePlate} ${row.bay}`.toLowerCase().includes(q),
    );
  }, [rows, query]);

  function downloadCsv() {
    const lines = [
      ["Name", "Plate", "Vehicle", "Bay", "End date"].map(csvCell).join(","),
      ...visible.map((row) =>
        [row.fullName, row.vehiclePlate, row.vehicleModel, row.bay, row.endDate].map(csvCell).join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    deliverFile(blob, "parkpass-gate-list.csv", "text/csv");
  }

  return (
    <section className="stack">
      <header>
        <p className="kicker">{t.gateKicker}</p>
        <h1>{t.gateTitle}</h1>
        <p className="lede">{t.gateLede}</p>
      </header>
      {error ? (
        <section className="empty">
          <h2>{t.gateLoadFail}</h2>
          <button type="button" className="btn btn-signal" onClick={() => setTick((value) => value + 1)}>{t.tryAgain}</button>
        </section>
      ) : !rows ? (
        <LoadingBlock label={t.loadingGate} />
      ) : (
        <>
          <div className="row">
            <label className="field grow">
              <span>{t.searchGate}</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="WXX 1234" />
            </label>
            <button type="button" className="btn btn-signal" disabled={visible.length === 0} onClick={downloadCsv}>
              {t.downloadCsv}
            </button>
          </div>
          {visible.length === 0 ? (
            <section className="empty">
              <h2>{rows.length === 0 ? t.noPaid : t.noMatches}</h2>
              <p>{rows.length === 0 ? t.noPaidBody : t.noMatchesBody}</p>
            </section>
          ) : (
            <div className="table-wrap">
              <table className="gate-table">
                <thead>
                  <tr>
                    <th>{t.name}</th>
                    <th>{t.plate}</th>
                    <th>{t.bay}</th>
                    <th>{t.ends}</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <tr key={`${row.vehiclePlate}-${row.bay}-${row.endDate}`}>
                      <td>{row.fullName}</td>
                      <td><Plate value={row.vehiclePlate} /></td>
                      <td>{row.bay}</td>
                      <td>{formatDate(row.endDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
