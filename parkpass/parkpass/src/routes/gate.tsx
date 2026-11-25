import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RequireAuth, RequireStaff } from "@/components/app-shell";
import { LoadingBlock } from "@/components/spinner";
import { listGatePermits, type GatePermit } from "@/lib/parkpass/api";
import { deliverFile } from "@/lib/parkpass/files";
import { formatDate } from "@/lib/parkpass/format";
import { pageMeta } from "@/lib/parkpass/schema";

export const Route = createFileRoute("/gate")({
  head: () =>
    pageMeta(
      "Gate list — ParkPass",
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
        if (!cancel) setError("Couldn't load the gate list.");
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
        <p className="kicker">Barrier</p>
        <h1>Gate list</h1>
        <p className="lede">Paid permits that are still inside their rental dates. Ended permits are left off.</p>
      </header>
      {error ? (
        <section className="empty">
          <h2>Couldn't load the gate list</h2>
          <button type="button" className="btn btn-signal" onClick={() => setTick((value) => value + 1)}>Try again</button>
        </section>
      ) : !rows ? (
        <LoadingBlock label="Loading the gate list…" />
      ) : (
        <>
          <div className="row">
            <label className="field grow">
              <span>Search name, plate, or bay</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="WXX 1234" />
            </label>
            <button type="button" className="btn btn-signal" disabled={visible.length === 0} onClick={downloadCsv}>
              Download CSV
            </button>
          </div>
          {visible.length === 0 ? (
            <section className="empty">
              <h2>{rows.length === 0 ? "No paid permits" : "No matches"}</h2>
              <p>{rows.length === 0 ? "Nothing is cleared for the barrier right now." : "Try another name or plate."}</p>
            </section>
          ) : (
            <div className="table-wrap">
              <table className="gate-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Plate</th>
                    <th>Bay</th>
                    <th>Ends</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <tr key={`${row.vehiclePlate}-${row.bay}-${row.endDate}`}>
                      <td>{row.fullName}</td>
                      <td>{row.vehiclePlate}</td>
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
