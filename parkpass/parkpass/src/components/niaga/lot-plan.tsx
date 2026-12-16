import type { ReactNode } from "react";
import { useNiagaCopy } from "@/lib/niaga/i18n";

/**
 * The two floors of Ruang Niaga as drawn in the old system's floor plan.
 * Cells are either a lot (by number) or a fixed feature of the building.
 * Staff see every lot's state; an applicant sees only where their own lot is.
 */
export type LotTone = "empty" | "reserved" | "tenant" | "claimed" | "mine" | "plain";

export type LotView = {
  id: string;
  number: string;
  tone: LotTone;
  name?: string | null;
  label: string;
};

type Cell =
  | { lot: string; span?: number }
  | {
      fixed: "surau" | "stairs" | "passage" | "stage" | "hall" | "blank";
      span?: number;
      rows?: number;
    }
  | { walkway: true };

const FLOOR_2: Cell[][] = [
  [
    { fixed: "surau" },
    { lot: "15" },
    { lot: "16" },
    { lot: "17" },
    { lot: "18", span: 2 },
    { lot: "19" },
    { lot: "20" },
    { lot: "21" },
    { lot: "22" },
    { fixed: "stairs" },
  ],
  [{ walkway: true }],
  [
    { lot: "30" },
    { lot: "29" },
    { lot: "28" },
    { lot: "27", span: 2 },
    { fixed: "passage" },
    { lot: "26", span: 2 },
    { lot: "25" },
    { lot: "24" },
    { lot: "23" },
  ],
];

const FLOOR_1: Cell[] = [
  { fixed: "blank" },
  { lot: "01" },
  { fixed: "stage", span: 2, rows: 2 },
  { lot: "02" },
  { fixed: "blank" },
  { fixed: "blank" },
  { lot: "03" },
  { lot: "04" },
  { fixed: "blank" },
  { lot: "05" },
  { fixed: "hall", span: 4, rows: 3 },
  { lot: "06" },
  { lot: "07" },
  { lot: "08" },
  { lot: "09" },
  { lot: "10" },
];

type PlanProps = {
  floor: 1 | 2;
  lots: Map<string, LotView>;
  selected?: string | null;
  landed?: string | null;
  onPick?: (lotId: string) => void;
  compact?: boolean;
};

export function lotId(floor: 1 | 2, number: string) {
  return `L${floor}-${number}`;
}

export function FloorPlan({ floor, lots, selected, landed, onPick, compact }: PlanProps) {
  const { n } = useNiagaCopy();
  const fixedLabel = (kind: string) =>
    kind === "surau"
      ? n.surau
      : kind === "stairs"
        ? n.stairs
        : kind === "passage"
          ? n.passage
          : kind === "stage"
            ? n.stage
            : kind === "hall"
              ? n.hall
              : "";

  const renderCell = (cell: Cell, key: string): ReactNode => {
    if ("walkway" in cell) {
      return (
        <div key={key} className="plan-walkway" style={{ gridColumn: "1 / -1" }}>
          {n.walkway}
        </div>
      );
    }
    if ("fixed" in cell) {
      const style = {
        gridColumn: cell.span ? `span ${cell.span}` : undefined,
        gridRow: cell.rows ? `span ${cell.rows}` : undefined,
      };
      if (cell.fixed === "blank") return <div key={key} aria-hidden="true" />;
      return (
        <div key={key} className={`plan-fixed is-${cell.fixed}`} style={style}>
          {fixedLabel(cell.fixed)}
        </div>
      );
    }
    const id = lotId(floor, cell.lot);
    const view = lots.get(id) ?? {
      id,
      number: cell.lot,
      tone: "empty" as LotTone,
      label: `${n.lotWord} ${cell.lot}`,
    };
    const cls = [
      "lot",
      `is-${view.tone}`,
      selected === id ? "is-selected" : "",
      landed === id ? "is-landed" : "",
      compact ? "is-compact" : "",
    ]
      .filter(Boolean)
      .join(" ");
    const style = { gridColumn: cell.span ? `span ${cell.span}` : undefined };
    if (!onPick) {
      return (
        <div key={key} className={cls} style={style} role="img" aria-label={view.label}>
          <b>{cell.lot}</b>
          {view.name ? <span>{view.name}</span> : null}
        </div>
      );
    }
    return (
      <button
        key={key}
        type="button"
        className={cls}
        style={style}
        aria-pressed={selected === id}
        aria-label={view.label}
        onClick={() => onPick(id)}
      >
        <b>{cell.lot}</b>
        {view.name ? <span>{view.name}</span> : null}
      </button>
    );
  };

  if (floor === 2) {
    return (
      <div className="plan-scroll">
        <div className="plan plan-2">
          {FLOOR_2.map((row, r) => (
            <div key={r} className="plan-row">
              {row.map((cell, c) => renderCell(cell, `${r}-${c}`))}
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="plan-scroll">
      <div className="plan plan-1">{FLOOR_1.map((cell, i) => renderCell(cell, `f1-${i}`))}</div>
    </div>
  );
}
