import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { refreshNavBadges } from "@/lib/nav-badges";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Printer, Search, Trash2, X } from "lucide-react";
import { RequireAuth } from "@/components/app-shell";
import { DocButton } from "@/components/file-bits";
import { NiagaStamp, loadError, rm } from "@/components/niaga/bits";
import {
  LetterDoc,
  defaultLetterFields,
  defaultVenue,
  usePrintLetter,
  type LetterFields,
} from "@/components/niaga/letter";
import { FloorPlan, type LotView } from "@/components/niaga/lot-plan";
import { Plate } from "@/components/plate";
import { Spinner } from "@/components/spinner";
import { alertConfirm, alertError, toast } from "@/lib/parkpass/alert";
import { useI18n } from "@/lib/parkpass/i18n";
import { pageMeta } from "@/lib/parkpass/schema";
import {
  decideNiaga,
  listBusinessTypes,
  listNiagaApplications,
  listNiagaLetters,
  listNiagaLots,
  listNiagaStaff,
  niagaMe,
  saveNiagaLetter,
  setBusinessType,
  setNiagaLot,
  setNiagaStaff,
  type NiagaLetterRecord,
  type NiagaLot,
  type NiagaStaffApplication,
  type NiagaStaffMember,
} from "@/lib/niaga/api";
import { formatShort, formatShortRange, todayKL } from "@/lib/niaga/dates";
import { niagaError, useNiagaCopy } from "@/lib/niaga/i18n";
import {
  DOC_MODES,
  daysBetween,
  isFoodBusiness,
  rentalFee,
  type DocMode,
  type NiagaRole,
} from "@/lib/niaga/schema";

const TABS = ["lots", "apps", "letters", "settings"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/niaga/admin")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab; app?: string } => ({
    tab: TABS.includes(search.tab as Tab) ? (search.tab as Tab) : undefined,
    app: typeof search.app === "string" && search.app.length <= 80 ? search.app : undefined,
  }),
  head: () =>
    pageMeta(
      "Pentadbiran Ruang Niaga — Laman ASiD",
      "Lot plan, applications, letters and settings for Ruang Niaga staff.",
    ),
  component: () => (
    <RequireAuth>
      <AdminPage />
    </RequireAuth>
  ),
});

type Data = { apps: NiagaStaffApplication[]; lots: NiagaLot[] };

function AdminPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/niaga/admin" });
  const { n } = useNiagaCopy();
  const { t } = useI18n();
  const tab: Tab = search.tab ?? "lots";
  const [role, setRole] = useState<NiagaRole | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<"expired" | "load" | null>(null);

  const reload = useCallback(async () => {
    try {
      const [apps, lots] = await Promise.all([listNiagaApplications(), listNiagaLots()]);
      setData({ apps, lots });
      setError(null);
      void refreshNavBadges();
    } catch (err) {
      setError(loadError(err));
    }
  }, []);

  useEffect(() => {
    let cancel = false;
    niagaMe()
      .then((me) => {
        if (cancel) return;
        setRole(me.role);
        if (me.role !== "none") void reload();
      })
      .catch((err: unknown) => {
        if (cancel) return;
        setRole("none");
        setError(loadError(err));
      });
    return () => {
      cancel = true;
    };
  }, [reload]);

  if (role === null) {
    return (
      <section className="state-screen" role="status">
        <Spinner size="lg" />
        <h1>{n.loading}</h1>
      </section>
    );
  }
  if (role === "none") {
    return (
      <section className="empty">
        <h2>{error === "expired" ? t.sessionTitle : n.staffOnly}</h2>
        <p>{error === "expired" ? t.sessionBody : n.staffOnlyBody}</p>
        <Link to="/niaga" className="btn btn-signal">
          {n.navMine}
        </Link>
      </section>
    );
  }

  const admin = role === "admin";
  const waiting = data
    ? data.apps.filter((a) => a.status === "pending" || (a.status === "approved" && !a.lot))
    : [];
  const pendingCount = data ? data.apps.filter((a) => a.status === "pending").length : 0;
  const setTab = (next: Tab, app?: string) => void navigate({ search: { tab: next, app } });

  return (
    <section className="niaga-admin">
      <nav className="admin-rail" aria-label={n.navAdmin}>
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? "page" : undefined}
            onClick={() => setTab(id)}
          >
            <span>{n.tabs[id]}</span>
            {id === "apps" && pendingCount > 0 ? (
              <span className="rail-count">{pendingCount}</span>
            ) : null}
          </button>
        ))}
      </nav>
      <div className="admin-main">
        {!admin ? <p className="viewer-note">{n.viewerNote}</p> : null}
        {!data ? (
          error ? (
            <section className="empty">
              <h2>{n.loadFail}</h2>
              <button type="button" className="btn btn-signal" onClick={() => void reload()}>
                {n.retry}
              </button>
            </section>
          ) : (
            <div className="state-inline" role="status">
              <Spinner />
              {n.loading}
            </div>
          )
        ) : tab === "lots" ? (
          <LotsTab
            data={data}
            waiting={waiting}
            admin={admin}
            reload={reload}
            openApp={(id) => setTab("apps", id)}
          />
        ) : tab === "apps" ? (
          <AppsTab
            data={data}
            admin={admin}
            reload={reload}
            selectedId={search.app ?? null}
            select={(id) =>
              void navigate({ search: { tab: "apps", app: id ?? undefined }, replace: true })
            }
          />
        ) : tab === "letters" ? (
          <LettersTab data={data} admin={admin} reload={reload} />
        ) : (
          <SettingsTab admin={admin} />
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Lot plan

function lotTone(lot: NiagaLot): LotView["tone"] {
  if (lot.status === "reserved") return "reserved";
  if (lot.status === "occupied") return lot.applicationId ? "tenant" : "claimed";
  return "empty";
}

function lotName(lot: NiagaLot): string | null {
  if (lot.status === "reserved") return lot.reserveLabel;
  if (lot.status === "occupied") return lot.applicationId ? lot.tenantName : lot.claimLabel;
  return null;
}

function LotsTab({
  data,
  waiting,
  admin,
  reload,
  openApp,
}: {
  data: Data;
  waiting: NiagaStaffApplication[];
  admin: boolean;
  reload: () => Promise<void>;
  openApp: (id: string) => void;
}) {
  const { n, lang } = useNiagaCopy();
  const [selected, setSelected] = useState<string>(data.lots[0]?.id ?? "L2-15");
  const [landed, setLanded] = useState<string | null>(null);
  const [pick, setPick] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [holdMode, setHoldMode] = useState<"reserve" | "claim" | null>(null);
  const [hold, setHold] = useState({ label: "", until: "", note: "" });
  const [ver, setVer] = useState(0);

  const byId = useMemo(() => new Map(data.lots.map((l) => [l.id, l])), [data.lots]);
  const views = useMemo(() => {
    const map = new Map<string, LotView>();
    const words = { empty: n.empty, reserved: n.reserved, tenant: n.occupied, claimed: n.claimed };
    for (const lot of data.lots) {
      const tone = lotTone(lot);
      const name = lotName(lot);
      map.set(lot.id, {
        id: lot.id,
        number: lot.number,
        tone,
        name,
        label: `${n.lot(lot.number)}, ${words[tone as keyof typeof words]}${name ? `, ${name}` : ""}`,
      });
    }
    return map;
  }, [data.lots, n]);

  const counts = useMemo(() => {
    let empty = 0;
    let reserved = 0;
    let used = 0;
    for (const lot of data.lots) {
      if (lot.status === "empty") empty += 1;
      else if (lot.status === "reserved") reserved += 1;
      else used += 1;
    }
    return { empty, reserved, used };
  }, [data.lots]);

  const lot = byId.get(selected);
  const tone = lot ? lotTone(lot) : "empty";

  useEffect(() => {
    setPick(waiting[0]?.id ?? "");
  }, [waiting]);

  function choose(id: string) {
    setSelected(id);
    setLanded(null);
    setHoldMode(null);
    setVer((v) => v + 1);
    // On narrow screens the details sit under the plans: bring them into view.
    const panel = document.querySelector(".lot-panel");
    if (panel && panel.getBoundingClientRect().top > window.innerHeight) {
      window.requestAnimationFrame(() =>
        panel.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    }
  }

  async function run(
    task: () => Promise<{ ok: boolean; message?: string }>,
    done: string,
    undo?: () => Promise<unknown>,
  ) {
    setBusy(true);
    try {
      const result = await task();
      if (!result.ok) {
        await alertError(n.tabs.lots, niagaError(lang, result.message ?? ""));
        return false;
      }
      await reload();
      void toast(
        done,
        undo
          ? {
              label: n.undo,
              run: () => {
                void undo().then(() => reload());
              },
            }
          : undefined,
      );
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function assign() {
    if (!lot) return;
    const app = waiting.find((a) => a.id === pick);
    if (!app) return;
    const wasPending = app.status === "pending";
    const ok = await run(
      async () => {
        const r = await decideNiaga({
          data: { id: app.id, action: "approve", lotId: lot.id, remarks: "" },
        });
        return r.ok ? { ok: true } : r;
      },
      n.lotAssigned(lot.number, app.businessName),
      wasPending
        ? () => decideNiaga({ data: { id: app.id, action: "reopen", lotId: null, remarks: "" } })
        : undefined,
    );
    if (ok) setLanded(lot.id);
  }

  async function free() {
    if (!lot) return;
    const name = lot.applicationId ? lot.tenantName : null;
    const confirmed = await alertConfirm(n.freeTitle(lot.number), n.freeBody(name), n.freeConfirm, {
      danger: true,
    });
    if (!confirmed) return;
    await run(
      () =>
        setNiagaLot({ data: { lotId: lot.id, action: "free", label: "", until: null, note: "" } }),
      n.lotFreed(lot.number),
    );
  }

  async function saveHold() {
    if (!lot || !holdMode) return;
    const ok = await run(
      () =>
        setNiagaLot({
          data: {
            lotId: lot.id,
            action: holdMode,
            label: hold.label,
            until: holdMode === "reserve" && hold.until ? hold.until : null,
            note: hold.note,
          },
        }),
      holdMode === "reserve" ? n.lotReserved(lot.number) : n.lotClaimed(lot.number),
      () =>
        setNiagaLot({ data: { lotId: lot.id, action: "free", label: "", until: null, note: "" } }),
    );
    if (ok) {
      setHoldMode(null);
      setHold({ label: "", until: "", note: "" });
    }
  }

  const chip = {
    empty: n.empty,
    reserved: n.reserved,
    tenant: n.occupied,
    claimed: n.claimed,
    mine: "",
    plain: "",
  }[tone];

  return (
    <div className="stack-lg">
      <h1 className="admin-h1">{n.tabs.lots}</h1>
      <div className="kpis">
        <div className="kpi">
          <span>{n.empty}</span>
          <strong key={`e${counts.empty}`} className="tick">
            {counts.empty}
          </strong>
          <small>{n.of26}</small>
        </div>
        <div className="kpi">
          <span>{n.reserved}</span>
          <strong key={`r${counts.reserved}`} className="tick">
            {counts.reserved}
          </strong>
        </div>
        <div className="kpi">
          <span>{n.occupied}</span>
          <strong key={`u${counts.used}`} className="tick">
            {counts.used}
          </strong>
        </div>
        <div className="kpi is-accent">
          <span>{n.waiting}</span>
          <strong key={`w${waiting.length}`} className="tick">
            {waiting.length}
          </strong>
        </div>
      </div>
      <div className="legend" aria-label={n.legend}>
        <strong>{n.legend}</strong>
        <span>
          <i className="sw is-empty" />
          {n.empty}
        </span>
        <span>
          <i className="sw is-reserved" />
          {n.reserved}
        </span>
        <span>
          <i className="sw is-tenant" />
          {n.occupied}
        </span>
        <span>
          <i className="sw is-claimed" />
          {n.claimed}
        </span>
      </div>
      <div className="lots-layout">
        <div className="lots-plans">
          <section className="card" aria-labelledby="t2">
            <div className="plan-head">
              <h2 id="t2">{n.floor(2)}</h2>
              <span className="muted small">{n.pickLot}</span>
            </div>
            <FloorPlan floor={2} lots={views} selected={selected} landed={landed} onPick={choose} />
          </section>
          <section className="card" aria-labelledby="t1">
            <div className="plan-head">
              <h2 id="t1">{n.floor1Name}</h2>
            </div>
            <FloorPlan floor={1} lots={views} selected={selected} landed={landed} onPick={choose} />
          </section>
        </div>

        {lot ? (
          <aside className="lot-panel card" aria-labelledby="sel-title" aria-live="polite">
            <div key={ver} className="panel-in stack">
              <div className="lot-panel-head">
                <div>
                  <span className="muted small">
                    {n.floor(lot.floor)}, {n.lotSize}
                  </span>
                  <h2 id="sel-title">{n.lot(lot.number)}</h2>
                </div>
                <span className={`chip chip-${tone}`}>{chip}</span>
              </div>

              {lot.status !== "empty" ? (
                <dl className="facts-dl">
                  {lot.status === "reserved" ? (
                    <>
                      <dt>{n.forLabel}</dt>
                      <dd className="strong">{lot.reserveLabel}</dd>
                      <dt>{n.until}</dt>
                      <dd>{lot.reserveUntil ? formatShort(lot.reserveUntil, lang) : "—"}</dd>
                      {lot.reserveNote ? (
                        <>
                          <dt>{n.note}</dt>
                          <dd>{lot.reserveNote}</dd>
                        </>
                      ) : null}
                    </>
                  ) : lot.applicationId ? (
                    <>
                      <dt>{n.tenant}</dt>
                      <dd className="strong">{lot.tenantName}</dd>
                      <dt>{n.period}</dt>
                      <dd>
                        <span className="mono">{lot.tenantRef}</span>
                        {lot.tenantDates
                          ? `, ${formatShortRange(lot.tenantDates.start, lot.tenantDates.end, lang)}`
                          : ""}
                      </dd>
                    </>
                  ) : (
                    <>
                      <dt>{n.use}</dt>
                      <dd className="strong">{lot.claimLabel}</dd>
                      {lot.claimNote ? (
                        <>
                          <dt>{n.note}</dt>
                          <dd>{lot.claimNote}</dd>
                        </>
                      ) : null}
                    </>
                  )}
                </dl>
              ) : null}

              {admin && (lot.status === "empty" || lot.status === "reserved") ? (
                <div className="panel-block">
                  {waiting.length > 0 ? (
                    <>
                      <div className="field">
                        <label htmlFor="assign-app">{n.assignTo}</label>
                        <select
                          id="assign-app"
                          value={pick}
                          onChange={(e) => setPick(e.target.value)}
                        >
                          {waiting.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.refNo}, {a.businessName}
                              {a.preferredFloor ? ` (${n.floor(a.preferredFloor)})` : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        className="btn btn-signal"
                        disabled={busy || !pick}
                        onClick={() => void assign()}
                      >
                        {busy ? <Spinner /> : null}
                        {n.approveLot(lot.number)}
                      </button>
                    </>
                  ) : (
                    <p className="muted">{n.noWaiting}</p>
                  )}
                </div>
              ) : null}

              {admin && lot.status === "empty" ? (
                <div className="panel-block">
                  {holdMode ? (
                    <form
                      className="stack"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void saveHold();
                      }}
                    >
                      <div className="field">
                        <label htmlFor="hold-label">{n.label}</label>
                        <input
                          id="hold-label"
                          value={hold.label}
                          maxLength={80}
                          placeholder={n.labelHint}
                          onChange={(e) => setHold({ ...hold, label: e.target.value })}
                        />
                      </div>
                      {holdMode === "reserve" ? (
                        <div className="field">
                          <label htmlFor="hold-until">{n.untilOptional}</label>
                          <input
                            id="hold-until"
                            type="date"
                            min={todayKL()}
                            value={hold.until}
                            onChange={(e) => setHold({ ...hold, until: e.target.value })}
                          />
                        </div>
                      ) : null}
                      <div className="field">
                        <label htmlFor="hold-note">
                          {n.note} <span className="optional">({n.optional})</span>
                        </label>
                        <input
                          id="hold-note"
                          value={hold.note}
                          maxLength={300}
                          onChange={(e) => setHold({ ...hold, note: e.target.value })}
                        />
                      </div>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => setHoldMode(null)}
                        >
                          {n.cancel}
                        </button>
                        <button
                          type="submit"
                          className="btn btn-signal"
                          disabled={busy || hold.label.trim().length < 1}
                        >
                          {holdMode === "reserve" ? n.reserve : n.claim}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setHoldMode("reserve")}
                      >
                        {n.reserve}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setHoldMode("claim")}
                      >
                        {n.claim}
                      </button>
                    </div>
                  )}
                </div>
              ) : null}

              {lot.status !== "empty" ? (
                <div className="panel-block">
                  {lot.applicationId ? (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => openApp(lot.applicationId as string)}
                    >
                      {n.openApp}
                    </button>
                  ) : null}
                  {admin ? (
                    <button
                      type="button"
                      className="btn btn-text-danger"
                      disabled={busy}
                      onClick={() => void free()}
                    >
                      {n.freeLot(lot.number)}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Applications

type Filter = "pending" | "approved" | "rejected" | "all";

function AppsTab({
  data,
  admin,
  reload,
  selectedId,
  select,
}: {
  data: Data;
  admin: boolean;
  reload: () => Promise<void>;
  selectedId: string | null;
  select: (id: string | null) => void;
}) {
  const { n, lang } = useNiagaCopy();
  const [filter, setFilter] = useState<Filter>(() => {
    const app = selectedId ? data.apps.find((a) => a.id === selectedId) : null;
    return app ? app.status : "pending";
  });
  const [query, setQuery] = useState("");
  const [leaving, setLeaving] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      pending: data.apps.filter((a) => a.status === "pending").length,
      approved: data.apps.filter((a) => a.status === "approved").length,
      rejected: data.apps.filter((a) => a.status === "rejected").length,
      all: data.apps.length,
    }),
    [data.apps],
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.apps.filter((a) => {
      if (filter !== "all" && a.status !== filter) return false;
      if (!q) return true;
      return [a.businessName, a.applicantName, a.icNumber, a.businessRegNo, a.refNo, a.email].some(
        (v) => v.toLowerCase().includes(q),
      );
    });
  }, [data.apps, filter, query]);

  const selected = selectedId ? (data.apps.find((a) => a.id === selectedId) ?? null) : null;

  return (
    <div className="stack-lg">
      <h1 className="admin-h1">{n.tabs.apps}</h1>
      <div className="apps-tools">
        <div className="filters" role="group" aria-label={n.status.pending}>
          {(["pending", "approved", "rejected", "all"] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              className={filter === f ? "is-on" : ""}
              onClick={() => setFilter(f)}
            >
              {n.filter[f]} <span className="filter-count">{counts[f]}</span>
            </button>
          ))}
        </div>
        <label className="search-box">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">{n.searchLabel}</span>
          <input
            type="search"
            value={query}
            placeholder={n.search}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>

      <div className="apps-layout">
        <div className="table-wrap apps-table-wrap">
          <table className="apps-table">
            <thead>
              <tr>
                <th scope="col">{n.colApp}</th>
                <th scope="col">{n.colPeriod}</th>
                <th scope="col">{n.colDocs}</th>
                <th scope="col">{n.colChoice}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="muted table-empty">
                    {n.noApps}
                  </td>
                </tr>
              ) : (
                rows.map((a) => {
                  const typhoidMissing =
                    isFoodBusiness(a.businessType) && a.workers.some((w) => !w.typhoidPath);
                  return (
                    <tr
                      key={a.id}
                      className={`${selected?.id === a.id ? "is-selected" : ""}${leaving === a.id ? " is-leaving" : ""}`}
                    >
                      <th scope="row">
                        <button type="button" className="row-link" onClick={() => select(a.id)}>
                          {a.businessName}
                        </button>
                        <span className="sub">
                          <span className="mono">{a.refNo}</span>, {a.applicantName}
                        </span>
                      </th>
                      <td>
                        {formatShortRange(a.startDate, a.endDate, lang)}
                        <span className="sub">{n.days(daysBetween(a.startDate, a.endDate))}</span>
                      </td>
                      <td>
                        <span className={`chip ${typhoidMissing ? "chip-stop" : "chip-go"}`}>
                          {typhoidMissing ? n.docsTyphoid : n.docsOk}
                        </span>
                      </td>
                      <td>
                        {a.status === "pending" ? (
                          a.preferredFloor ? (
                            n.floor(a.preferredFloor)
                          ) : (
                            n.anyFloor
                          )
                        ) : (
                          <NiagaStamp status={a.status} />
                        )}
                        <span className="sub">{a.businessType}</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {selected ? (
          <AppPanel
            key={selected.id}
            app={selected}
            lots={data.lots}
            admin={admin}
            reload={reload}
            close={() => select(null)}
            onDecided={(id) => {
              setLeaving(id);
              window.setTimeout(() => setLeaving(null), 400);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

function AppPanel({
  app,
  lots,
  admin,
  reload,
  close,
  onDecided,
}: {
  app: NiagaStaffApplication;
  lots: NiagaLot[];
  admin: boolean;
  reload: () => Promise<void>;
  close: () => void;
  onDecided: (id: string) => void;
}) {
  const { n, lang } = useNiagaCopy();
  const free = lots.filter((l) => l.status !== "occupied" || l.applicationId === app.id);
  const preferred = free.filter((l) => !app.preferredFloor || l.floor === app.preferredFloor);
  const [lotId, setLotId] = useState<string>(app.lot?.id ?? preferred[0]?.id ?? free[0]?.id ?? "");
  const [remarks, setRemarks] = useState(app.adminRemarks ?? "");
  const [remarksError, setRemarksError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const days = daysBetween(app.startDate, app.endDate);
  const chosen = lots.find((l) => l.id === lotId);

  async function decide(action: "approve" | "reject" | "reopen") {
    if (action === "reject") {
      if (!remarks.trim()) {
        setRemarksError(niagaError(lang, "Write a reason for the applicant"));
        document.getElementById("remarks")?.focus();
        return;
      }
      const ok = await alertConfirm(
        n.rejectTitle,
        n.rejectBody(app.applicantName),
        n.rejectConfirm,
        { danger: true },
      );
      if (!ok) return;
    }
    setBusy(true);
    try {
      const result = await decideNiaga({
        data: { id: app.id, action, lotId: action === "approve" ? lotId : null, remarks },
      });
      if (!result.ok) {
        await alertError(n.decisionTitle, niagaError(lang, result.message));
        return;
      }
      if (action !== "reopen") onDecided(app.id);
      await reload();
      const text =
        action === "approve"
          ? n.approved(app.refNo, chosen?.number ?? "")
          : action === "reject"
            ? n.rejected(app.refNo)
            : n.reopened(app.refNo);
      const undoable = action !== "reopen" && app.status === "pending";
      void toast(
        result.mailError && action !== "reopen" ? `${text} ${n.mailFail}` : text,
        undoable
          ? {
              label: n.undo,
              run: () => {
                void decideNiaga({
                  data: { id: app.id, action: "reopen", lotId: null, remarks: "" },
                }).then(() => reload());
              },
            }
          : undefined,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="app-panel card" aria-labelledby="d-title">
      <div className="app-panel-head">
        <div>
          <span className="mono muted small">{app.refNo}</span>
          <h2 id="d-title">{app.businessName}</h2>
          <NiagaStamp status={app.status} />
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label={n.close}
          title={n.close}
          onClick={close}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="app-panel-body">
        {app.imported ? <p className="chip chip-plain">{n.imported}</p> : null}
        <dl className="facts-dl">
          <dt>{n.applicant}</dt>
          <dd>
            {app.applicantName}
            <span className="mono block small">{app.icNumber}</span>
          </dd>
          <dt>{n.ssm}</dt>
          <dd className="mono small">{app.businessRegNo}</dd>
          <dt>{n.hours}</dt>
          <dd>{app.operatingHours}</dd>
          <dt>{n.phone}</dt>
          <dd>
            <a href={`tel:${app.phonePersonal}`}>{app.phonePersonal}</a>
            {app.phoneOffice ? <span className="block small">{app.phoneOffice}</span> : null}
          </dd>
          <dt>{n.email}</dt>
          <dd className="break">{app.email}</dd>
          <dt>{n.dates}</dt>
          <dd>
            {formatShortRange(app.startDate, app.endDate, lang)}, {n.days(days)}
          </dd>
          <dt>{n.rent}</dt>
          <dd className="strong">{rm(rentalFee(app.dailyRate, app.lotCount, days))}</dd>
          <dt>{n.businessAddress}</dt>
          <dd>{app.businessAddress}</dd>
        </dl>

        <div>
          <h3 className="h-xs">{n.docs}</h3>
          <ul className="doc-stack">
            {app.receiptPath ? (
              <li>
                <DocButton path={app.receiptPath} label={n.receiptDoc} />
              </li>
            ) : null}
            {app.documentPaths.map((path, i) => (
              <li key={path}>
                <DocButton path={path} label={n.supportDoc(i + 1)} />
              </li>
            ))}
            {app.workers.map((w, i) =>
              w.typhoidPath ? (
                <li key={`t${i}`}>
                  <DocButton path={w.typhoidPath} label={n.typhoidOf(w.name)} />
                </li>
              ) : null,
            )}
          </ul>
          <p className="muted small">
            {n.counts(app.workers.length, app.vehicles.length, app.salesItems.length)}
          </p>
        </div>

        <details className="more">
          <summary>
            {n.workers}, {n.vehiclesLabel.toLowerCase()}, {n.sales.toLowerCase()}
          </summary>
          <ul className="plain-list">
            {app.workers.map((w, i) => (
              <li key={i}>
                {w.name} <span className="mono small">{w.ic}</span> {w.phone}
                {isFoodBusiness(app.businessType) && !w.typhoidPath ? (
                  <span className="chip chip-stop">{n.docsTyphoid}</span>
                ) : null}
              </li>
            ))}
          </ul>
          {app.vehicles.length ? (
            <ul className="plain-list">
              {app.vehicles.map((v, i) => (
                <li key={i}>
                  <Plate value={v.plate} /> {v.model}, {v.driverName}
                </li>
              ))}
            </ul>
          ) : null}
          <ul className="plain-list">
            {app.salesItems.map((s, i) => (
              <li key={i}>
                {s.item}, {s.quantity}, RM {s.price}
              </li>
            ))}
          </ul>
        </details>

        {admin ? (
          <div className="decision">
            <h3 className="h-xs">{n.decisionTitle}</h3>
            {app.status !== "rejected" ? (
              <div className="field">
                <label htmlFor="lot-pick">{n.lotSelect}</label>
                <select id="lot-pick" value={lotId} onChange={(e) => setLotId(e.target.value)}>
                  {[1, 2].map((floor) => (
                    <optgroup key={floor} label={n.floor(floor)}>
                      {free
                        .filter((l) => l.floor === floor)
                        .map((l) => (
                          <option key={l.id} value={l.id}>
                            {n.lot(l.number)}
                            {l.status === "reserved"
                              ? ` (${n.reserved}: ${l.reserveLabel ?? ""})`
                              : ""}
                            {l.applicationId === app.id ? ` (${n.yourLot})` : ""}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="field">
              <label htmlFor="remarks">{n.remarksLabel}</label>
              <textarea
                id="remarks"
                rows={3}
                value={remarks}
                aria-invalid={remarksError ? true : undefined}
                aria-describedby={remarksError ? "remarks-err" : "remarks-hint"}
                onChange={(e) => {
                  setRemarks(e.target.value);
                  if (remarksError) setRemarksError(null);
                }}
              />
              {remarksError ? (
                <p id="remarks-err" className="err">
                  {remarksError}
                </p>
              ) : (
                <p id="remarks-hint" className="hint">
                  {n.remarksHint}
                </p>
              )}
            </div>
            <div className="decision-actions">
              {app.status === "pending" || (app.status === "approved" && !app.lot) ? (
                <>
                  {app.status === "pending" ? (
                    <button
                      type="button"
                      className="btn btn-cone"
                      disabled={busy}
                      onClick={() => void decide("reject")}
                    >
                      {n.reject}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-signal"
                    disabled={busy || !lotId}
                    onClick={() => void decide("approve")}
                  >
                    {busy ? <Spinner /> : null}
                    {chosen ? n.approve(chosen.number) : n.approveNoLot}
                  </button>
                </>
              ) : (
                <>
                  {app.status === "approved" && lotId !== app.lot?.id ? (
                    <button
                      type="button"
                      className="btn btn-signal"
                      disabled={busy || !lotId}
                      onClick={() => void decide("approve")}
                    >
                      {chosen ? n.approve(chosen.number) : n.approveNoLot}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={busy}
                    onClick={() => void decide("reopen")}
                  >
                    {n.reopen}
                  </button>
                </>
              )}
            </div>
          </div>
        ) : app.adminRemarks ? (
          <div className="remarks">
            <strong>{n.remarks}</strong>
            <p>{app.adminRemarks}</p>
          </div>
        ) : null}
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Letters

function LettersTab({
  data,
  admin,
  reload,
}: {
  data: Data;
  admin: boolean;
  reload: () => Promise<void>;
}) {
  const { n, lang } = useNiagaCopy();
  const approved = useMemo(() => data.apps.filter((a) => a.status === "approved"), [data.apps]);
  const [appId, setAppId] = useState<string>(approved[0]?.id ?? "");
  const app = approved.find((a) => a.id === appId) ?? null;
  const [mode, setMode] = useState<DocMode>("surat");
  const [fields, setFields] = useState<LetterFields | null>(app ? defaultLetterFields(app) : null);
  const [archive, setArchive] = useState<NiagaLetterRecord[] | null>(null);
  const [busy, setBusy] = useState(false);
  const { print, layer } = usePrintLetter();
  const deskRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);

  // Fit the A4 sheet (794px wide) into the preview column.
  useEffect(() => {
    const el = deskRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const fit = () => setZoom(Math.min(1, Math.max(0.35, (el.clientWidth - 40) / 794)));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [app]);

  // The letterhead footer sits at the bottom of each A4 sheet. If a sheet's
  // content grows past A4, the footer would print on a page of its own: warn.
  const [tooLong, setTooLong] = useState(false);
  useEffect(() => {
    const desk = deskRef.current;
    if (!desk || typeof ResizeObserver === "undefined") return;
    const check = () => {
      const sheets = Array.from(desk.querySelectorAll<HTMLElement>(".lt-sheet"));
      setTooLong(sheets.some((sheet) => sheet.offsetHeight / sheet.offsetWidth > 297 / 210 + 0.005));
    };
    check();
    const observer = new ResizeObserver(check);
    desk.querySelectorAll(".lt-sheet").forEach((sheet) => observer.observe(sheet));
    return () => observer.disconnect();
  }, [app, fields, mode]);

  useEffect(() => {
    setFields(app ? defaultLetterFields(app) : null);
    // Only when a different tenant is picked; edits stay while data reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appId]);

  useEffect(() => {
    let cancel = false;
    listNiagaLetters()
      .then((rows) => !cancel && setArchive(rows))
      .catch(() => !cancel && setArchive([]));
    return () => {
      cancel = true;
    };
  }, []);

  if (!app || !fields) {
    return (
      <div className="stack-lg">
        <h1 className="admin-h1">{n.lettersTitle}</h1>
        <section className="empty">
          <h2>{n.noApproved}</h2>
        </section>
      </div>
    );
  }

  const days = daysBetween(app.startDate, app.endDate);
  const total = rentalFee(fields.dailyRate || 0, fields.lotCount || 1, days);
  const set = <K extends keyof LetterFields>(key: K, value: LetterFields[K]) =>
    setFields({ ...fields, [key]: value });

  async function saveAndPrint() {
    if (!app || !fields) return;
    if (!admin) {
      print(app, fields, mode);
      return;
    }
    setBusy(true);
    try {
      const result = await saveNiagaLetter({ data: { id: app.id, mode, ...fields } });
      if (!result.ok) {
        await alertError(n.lettersTitle, niagaError(lang, result.message));
        return;
      }
      print(app, fields, mode);
      void toast(n.letterSaved(fields.refNo));
      await reload();
      setArchive(await listNiagaLetters());
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-lg">
      {layer}
      <h1 className="admin-h1">{n.lettersTitle}</h1>
      <div className="letters-layout">
        <form
          className="card letter-form stack"
          onSubmit={(e) => {
            e.preventDefault();
            void saveAndPrint();
          }}
        >
          <div className="field">
            <label htmlFor="tenant">{n.tenantPick}</label>
            <select id="tenant" value={appId} onChange={(e) => setAppId(e.target.value)}>
              {approved.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.refNo}, {a.businessName}
                  {a.lot ? ` (${n.lot(a.lot.number)})` : ""}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="mode-pick">
            <legend>{n.docMode}</legend>
            {DOC_MODES.map((m) => (
              <label key={m} className={mode === m ? "is-on" : ""}>
                <input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} />
                {n.modes[m]}
              </label>
            ))}
          </fieldset>
          <div className="field">
            <label htmlFor="ref">{n.letterRef}</label>
            <input
              id="ref"
              className="mono"
              value={fields.refNo}
              onChange={(e) => set("refNo", e.target.value)}
            />
          </div>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="masihi">{n.dateMasihi}</label>
              <input
                id="masihi"
                value={fields.dateMasihi}
                onChange={(e) => set("dateMasihi", e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="hijri">{n.dateHijri}</label>
              <input
                id="hijri"
                dir="rtl"
                lang="ms-Arab"
                className="jawi"
                value={fields.dateHijri}
                onChange={(e) => set("dateHijri", e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="venue">{n.venue}</label>
            <input
              id="venue"
              value={fields.venue}
              placeholder={defaultVenue(app)}
              onChange={(e) => set("venue", e.target.value)}
            />
          </div>
          <div className="grid-3">
            <div className="field">
              <label htmlFor="rate">{n.rate}</label>
              <input
                id="rate"
                type="number"
                min={0}
                step="0.5"
                value={fields.dailyRate}
                onChange={(e) => set("dailyRate", Number(e.target.value))}
              />
            </div>
            <div className="field">
              <label htmlFor="lots">{n.lots}</label>
              <input
                id="lots"
                type="number"
                min={1}
                max={10}
                value={fields.lotCount}
                onChange={(e) => set("lotCount", Number(e.target.value))}
              />
            </div>
            <div className="field">
              <span>{n.dayCount}</span>
              <output className="readonly">{days}</output>
            </div>
          </div>
          <div className="total-line">
            <span>{n.total}</span>
            <strong>{rm(total)}</strong>
          </div>
          <button type="submit" className="btn btn-signal" disabled={busy}>
            {busy ? <Spinner /> : <Printer size={18} aria-hidden="true" />}
            {admin ? n.saveLetter : n.printLetter}
          </button>
          <div className="archive">
            <h2 className="h-xs">{n.archive}</h2>
            {archive === null ? (
              <Spinner />
            ) : archive.length === 0 ? (
              <p className="muted small">{n.archiveEmpty}</p>
            ) : (
              <ul className="plain-list small">
                {archive.slice(0, 8).map((r) => (
                  <li key={r.id}>
                    <span className="mono">{r.refNo}</span>, {r.businessName}, {n.modes[r.docMode]}
                    <span className="muted block">
                      {formatShort(r.savedAt.slice(0, 10), lang)}
                      {r.savedBy ? ` ${n.savedBy(r.savedBy)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </form>
        <div className="paper-desk" aria-label={n.modes[mode]} ref={deskRef}>
          {tooLong ? (
            <p className="notice notice-amber paper-warn" role="status">
              {n.letterTooLong}
            </p>
          ) : null}
          <div className="paper-scale" style={{ zoom: zoom }}>
            <LetterDoc app={app} fields={fields} mode={mode} />
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Settings

function SettingsTab({ admin }: { admin: boolean }) {
  const { n, lang } = useNiagaCopy();
  const [staff, setStaff] = useState<NiagaStaffMember[] | null>(null);
  const [types, setTypes] = useState<string[] | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "viewer">("viewer");
  const [newType, setNewType] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [s, ty] = await Promise.all([
      admin ? listNiagaStaff() : Promise.resolve([]),
      listBusinessTypes(),
    ]);
    setStaff(s);
    setTypes(ty);
  }, [admin]);

  useEffect(() => {
    void load().catch(() => {
      setStaff([]);
      setTypes([]);
    });
  }, [load]);

  async function call(task: () => Promise<{ ok: boolean; message?: string }>, done: string) {
    setBusy(true);
    try {
      const result = await task();
      if (!result.ok) {
        await alertError(n.tabs.settings, niagaError(lang, result.message ?? ""));
        return false;
      }
      await load();
      void toast(done);
      return true;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-lg">
      <h1 className="admin-h1">{n.tabs.settings}</h1>
      {admin ? (
        <section className="card stack" aria-labelledby="staff-title">
          <div>
            <h2 id="staff-title">{n.staffTitle}</h2>
            <p className="muted small">{n.staffHint}</p>
          </div>
          {staff === null ? (
            <Spinner />
          ) : (
            <ul className="staff-list">
              {staff.map((s) => (
                <li key={s.email}>
                  <span className="staff-who">
                    <strong className="break">{s.email}</strong>
                    <span className="muted small">{s.name ?? n.invited}</span>
                  </span>
                  <select
                    aria-label={`${n.role}, ${s.email}`}
                    value={s.role}
                    disabled={busy}
                    onChange={(e) =>
                      void call(
                        () =>
                          setNiagaStaff({
                            data: { email: s.email, role: e.target.value as "admin" | "viewer" },
                          }),
                        n.saved,
                      )
                    }
                  >
                    <option value="admin">{n.roleAdmin}</option>
                    <option value="viewer">{n.roleViewer}</option>
                  </select>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={n.removeStaff(s.email)}
                    title={n.removeStaff(s.email)}
                    disabled={busy}
                    onClick={async () => {
                      const ok = await alertConfirm(
                        n.removeStaffTitle,
                        n.removeStaffBody(s.email),
                        n.removeConfirm,
                        { danger: true },
                      );
                      if (ok)
                        await call(
                          () => setNiagaStaff({ data: { email: s.email, role: "none" } }),
                          n.saved,
                        );
                    }}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="inline-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await call(() => setNiagaStaff({ data: { email, role } }), n.saved)) setEmail("");
            }}
          >
            <div className="field grow">
              <label htmlFor="staff-email">{n.staffEmail}</label>
              <input
                id="staff-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="staff-role">{n.role}</label>
              <select
                id="staff-role"
                value={role}
                onChange={(e) => setRole(e.target.value as "admin" | "viewer")}
              >
                <option value="viewer">{n.roleViewer}</option>
                <option value="admin">{n.roleAdmin}</option>
              </select>
            </div>
            <button type="submit" className="btn btn-signal" disabled={busy || !email.trim()}>
              {n.addStaff}
            </button>
          </form>
        </section>
      ) : null}

      <section className="card stack" aria-labelledby="types-title">
        <div>
          <h2 id="types-title">{n.typesTitle}</h2>
          <p className="muted small">{n.typesHint}</p>
        </div>
        {types === null ? (
          <Spinner />
        ) : (
          <ul className="type-list">
            {types.map((name) => (
              <li key={name}>
                <span>{name}</span>
                {admin && name !== "Lain-lain Peruncitan" ? (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={n.removeType(name)}
                    title={n.removeType(name)}
                    disabled={busy}
                    onClick={() =>
                      void call(() => setBusinessType({ data: { name, remove: true } }), n.saved)
                    }
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {admin ? (
          <form
            className="inline-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await call(
                  () => setBusinessType({ data: { name: newType, remove: false } }),
                  n.saved,
                )
              )
                setNewType("");
            }}
          >
            <div className="field grow">
              <label htmlFor="new-type">{n.newType}</label>
              <input
                id="new-type"
                value={newType}
                maxLength={80}
                onChange={(e) => setNewType(e.target.value)}
              />
            </div>
            <button
              type="submit"
              className="btn btn-ghost"
              disabled={busy || newType.trim().length < 2}
            >
              {n.addType}
            </button>
          </form>
        ) : null}
      </section>
    </div>
  );
}
