import { StatusStamp } from "@/components/status-stamp";
import { refreshNavBadges } from "@/lib/nav-badges";
import { Plate } from "@/components/plate";
import { useEffect, useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { RequireAuth, RequireStaff, useMe } from "@/components/app-shell";
import { PermitHistory } from "@/components/permit-history";
import { getBearerToken } from "@/lib/auth/client";
import { DocButton, StoredFile } from "@/components/file-bits";
import { LoadingBlock, Spinner } from "@/components/spinner";
import {
  assignRole,
  deletePerson,
  listStaffApplications,
  listStaffZones,
  listUsers,
  removeBayPhoto,
  removeSlot,
  removeZone,
  reviewApplication,
  saveZone,
  updateSlotStatus,
  type AssignableSlot,
  type StaffApplication,
  type StaffSlot,
  type StaffUser,
  type StaffZone,
} from "@/lib/parkpass/api";
import { apiUrl, deliverFile, downloadName, fetchPrivateFile, openPrivateFile, uploadPrivateFile } from "@/lib/parkpass/files";
import { endingThisMonth, rentalQuote } from "@/lib/parkpass/format";
import { payText, roleText, statusText, textOf, uiDate, uiRm, useI18n } from "@/lib/parkpass/i18n";
import { REJECT_REASON_MAX, pageMeta, zoneSchema, type Role, type SlotStatus } from "@/lib/parkpass/schema";
import { alertConfirm, alertError, alertSuccess } from "@/lib/parkpass/alert";

type Tab = "zones" | "applications" | "letters" | "users";

export const Route = createFileRoute("/admin")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } => {
    const tab = search.tab;
    if (tab === "zones" || tab === "applications" || tab === "letters" || tab === "users") return { tab };
    return {};
  },
  head: () =>
    pageMeta(
      "Staff desk — Laman ASiD",
      "Review parking applications, set RM amounts, verify payments, manage bays, and assign roles.",
    ),
  component: AdminPage,
});

function AdminPage() {
  return (
    <RequireAuth>
      <RequireStaff>
        <AdminDesk />
      </RequireStaff>
    </RequireAuth>
  );
}

function AdminDesk() {
  const { role } = useMe();
  const { t } = useI18n();
  const search = Route.useSearch();
  const isAdmin = role === "admin";
  const tab = (search.tab === "users" || search.tab === "letters") && !isAdmin ? "applications" : (search.tab ?? "applications");

  return (
    <section className="stack">
      <header className="desk-head">
        <p className="kicker">{isAdmin ? t.admin : t.viewer}</p>
        <h1>{t.staffDesk}</h1>
        {!isAdmin ? <p className="muted">{t.viewerNote}</p> : null}
      </header>
      <DeskDashboard isAdmin={isAdmin} />
      <nav className="tabs" aria-label="Staff sections">
        <TabLink tab="applications" current={tab}>{t.tabApplications}</TabLink>
        {isAdmin ? <TabLink tab="letters" current={tab}>{t.tabLetters}</TabLink> : null}
        <TabLink tab="zones" current={tab}>{t.tabZones}</TabLink>
        {isAdmin ? <TabLink tab="users" current={tab}>{t.tabUsers}</TabLink> : null}
      </nav>
      {tab === "zones" ? <ZonesPanel isAdmin={isAdmin} /> : null}
      {tab === "applications" ? <ApplicationsPanel isAdmin={isAdmin} /> : null}
      {tab === "letters" && isAdmin ? <LettersPanel /> : null}
      {tab === "users" && isAdmin ? <UsersPanel /> : null}
    </section>
  );
}

function DeskDashboard({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useI18n();
  const [cards, setCards] = useState<{ n: number; label: string; tone: string; tab: Tab }[] | null>(null);

  useEffect(() => {
    let cancel = false;
    Promise.allSettled([listStaffApplications()]).then(([appsResult]) => {
      if (cancel) return;
      const apps = appsResult.status === "fulfilled" ? appsResult.value.applications : [];
      const next = [
        { n: apps.filter((row) => row.status === "pending").length, label: t.dashReview, tone: "indigo", tab: "applications" as Tab },
        { n: apps.filter((row) => row.paymentStatus === "pending_verification").length, label: t.dashReceipts, tone: "gold", tab: "applications" as Tab },
        isAdmin
          ? { n: apps.filter((row) => row.status === "accepted" && row.paymentStatus === "paid" && !row.letterPath).length, label: t.dashLetter, tone: "teal", tab: "letters" as Tab }
          : { n: apps.filter((row) => endingThisMonth(row.endDate, row.status)).length, label: t.dashEnding, tone: "cone", tab: "applications" as Tab },
      ];
      setCards(next);
    });
    return () => {
      cancel = true;
    };
  }, [isAdmin, t]);

  if (!cards) return <LoadingBlock label={t.loadingApps} />;

  return (
    <div className="dash-grid">
      {cards.map((card) => (
        <Link key={card.label} to="/admin" search={{ tab: card.tab }} className={`dash-card ${card.tone}`}>
          <strong>{card.n}</strong>
          <span>{card.label}</span>
        </Link>
      ))}
    </div>
  );
}

function TabLink({ tab, current, children }: { tab: Tab; current: Tab; children: string }) {
  return (
    <Link to="/admin" search={{ tab }} className={current === tab ? "is-on" : ""} role="tab" aria-selected={current === tab}>
      {children}
    </Link>
  );
}

function ZonesPanel({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useI18n();
  const [zones, setZones] = useState<StaffZone[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancel = false;
    listStaffZones()
      .then((result) => {
        if (!cancel) {
          setZones(result.zones);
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

  if (error) {
    return (
      <section className="empty">
        <h2>{t.buildingsFail}</h2>
        <button type="button" className="btn btn-signal" onClick={() => setTick((value) => value + 1)}>{t.tryAgain}</button>
      </section>
    );
  }
  if (!zones) return <LoadingBlock label={t.loadingBuildings} />;

  return (
    <div className="stack">
      {isAdmin ? <NewZone onSaved={() => setTick((value) => value + 1)} /> : null}
      {zones.map((zone) => (
        <ZoneEditor key={`${zone.id}-${zone.slots.map((slot) => slot.id + slot.status).join(",")}`} zone={zone} isAdmin={isAdmin} onChange={() => setTick((value) => value + 1)} />
      ))}
    </div>
  );
}

function NewZone({ onSaved }: { onSaved: () => void }) {
  const { t, lang } = useI18n();
  const [dormName, setDormName] = useState("Dahlia");
  const [buildingNumber, setBuildingNumber] = useState("4");
  const [name, setName] = useState("");
  const [slotCount, setSlotCount] = useState("10");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = zoneSchema.safeParse({
      dormName,
      buildingNumber: Number(buildingNumber),
      name,
      slotCount: Number(slotCount),
    });
    if (!parsed.success) {
      void alertError(t.checkBuilding, textOf(lang, parsed.error.issues[0]?.message ?? t.checkBuilding));
      return;
    }
    setBusy(true);
    const result = await saveZone({ data: parsed.data });
    setBusy(false);
    if (!result.ok) {
      void alertError(t.buildingNotSaved, textOf(lang, result.message));
      return;
    }
    setName("");
    void alertSuccess(t.buildingAdded, result.keptExtra ? t.slotsKept : undefined);
    onSaved();
  }

  return (
    <form className="zone-card stack" onSubmit={onSubmit}>
      <h3>{t.addBuilding}</h3>
      <div className="form-grid two">
        <label className="field"><span>{t.dorm}</span><input value={dormName} onChange={(event) => setDormName(event.target.value)} required /></label>
        <label className="field"><span>{t.buildingNo}</span><input inputMode="numeric" value={buildingNumber} onChange={(event) => setBuildingNumber(event.target.value)} required /></label>
        <label className="field"><span>{t.name}</span><input value={name} onChange={(event) => setName(event.target.value)} placeholder="Dahlia 4" required /></label>
        <label className="field"><span>{t.slots}</span><input inputMode="numeric" value={slotCount} onChange={(event) => setSlotCount(event.target.value)} required /></label>
      </div>
      <button type="submit" className="btn btn-signal" disabled={busy}>{busy ? <Spinner /> : null}{busy ? t.saving : t.createBuilding}</button>
    </form>
  );
}

function ZoneEditor({ zone, isAdmin, onChange }: { zone: StaffZone; isAdmin: boolean; onChange: () => void }) {
  const { t, lang } = useI18n();
  const [dormName, setDormName] = useState(zone.dormName);
  const [buildingNumber, setBuildingNumber] = useState(String(zone.buildingNumber));
  const [name, setName] = useState(zone.name);
  const [slotCount, setSlotCount] = useState(String(zone.slots.length || 10));
  const [busy, setBusy] = useState(false);

  async function onSave(event: FormEvent) {
    event.preventDefault();
    const parsed = zoneSchema.safeParse({
      id: zone.id,
      dormName,
      buildingNumber: Number(buildingNumber),
      name,
      slotCount: Number(slotCount),
    });
    if (!parsed.success) {
      void alertError(t.checkBuilding, textOf(lang, parsed.error.issues[0]?.message ?? t.checkBuilding));
      return;
    }
    setBusy(true);
    const result = await saveZone({ data: parsed.data });
    setBusy(false);
    if (!result.ok) {
      void alertError(t.buildingNotSaved, textOf(lang, result.message));
      return;
    }
    void alertSuccess(
      t.buildingSaved,
      result.keptExtra ? t.baysKeptApps : t.baysKept,
    );
    onChange();
  }

  async function onDelete() {
    const confirmed = await alertConfirm(t.deleteBuildingTitle, t.deleteBuildingBody, t.deleteBuilding);
    if (!confirmed) return;
    setBusy(true);
    const result = await removeZone({ data: zone.id });
    setBusy(false);
    if (!result.ok) {
      void alertError(t.buildingNotDeleted, textOf(lang, result.message));
      return;
    }
    void alertSuccess(t.buildingDeleted);
    onChange();
  }

  return (
    <form className="zone-card stack" onSubmit={onSave}>
      <div className="spread">
        <h3>{zone.name}</h3>
        <span className="muted">{t.nSlots(zone.slots.length)}</span>
      </div>
      {isAdmin ? (
        <div className="form-grid two">
          <label className="field"><span>{t.dorm}</span><input value={dormName} onChange={(event) => setDormName(event.target.value)} /></label>
          <label className="field"><span>{t.buildingNo}</span><input value={buildingNumber} onChange={(event) => setBuildingNumber(event.target.value)} /></label>
          <label className="field"><span>{t.name}</span><input value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="field"><span>{t.slotCount}</span><input value={slotCount} onChange={(event) => setSlotCount(event.target.value)} /></label>
        </div>
      ) : (
        <p className="muted">{t.buildingLine(zone.dormName, zone.buildingNumber)}</p>
      )}
      <div className="slot-admin">
        {zone.slots.map((slot) => (
          <SlotBay key={slot.id} slot={slot} isAdmin={isAdmin} onChange={onChange} />
        ))}
      </div>
      {isAdmin ? (
        <div className="row">
          <button type="submit" className="btn btn-signal" disabled={busy}>{busy ? <Spinner /> : null}{busy ? t.saving : t.saveBuilding}</button>
          <button type="button" className="btn btn-cone" disabled={busy} onClick={() => void onDelete()}>{busy ? <Spinner /> : null}{t.deleteBuilding}</button>
        </div>
      ) : null}
    </form>
  );
}

function SlotBay({ slot, isAdmin, onChange }: { slot: StaffSlot; isAdmin: boolean; onChange: () => void }) {
  const { t, lang } = useI18n();
  const [busy, setBusy] = useState(false);

  async function onFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    try {
      await uploadPrivateFile(file, "bay", slot.id);
      void alertSuccess(t.photoSaved, slot.code);
      onChange();
    } catch (err) {
      void alertError(t.photoNotSaved, err instanceof Error ? textOf(lang, err.message) : t.uploadFailed);
    } finally {
      setBusy(false);
    }
  }

  async function onRemovePhoto() {
    const confirmed = await alertConfirm(t.removePhotoTitle(slot.code), t.removePhotoBody, t.removePhoto);
    if (!confirmed) return;
    const result = await removeBayPhoto({ data: slot.id });
    if (!result.ok) void alertError(t.photoNotRemoved, textOf(lang, result.message));
    else {
      void alertSuccess(t.photoRemoved);
      onChange();
    }
  }

  return (
    <article>
      <strong>{slot.code}</strong>
      {slot.hasPhoto ? <BayPhoto slotId={slot.id} code={slot.code} /> : <p className="muted">{t.noPhoto}</p>}
      {slot.held ? <span className="badge">{t.permitLinked}</span> : null}
      {isAdmin ? (
        <>
          <select
            aria-label={t.bayStatus(slot.code)}
            value={slot.status}
            onChange={(event) => {
              const status = event.target.value as SlotStatus;
              void updateSlotStatus({ data: { slotId: slot.id, status } }).then((result) => {
                if (!result.ok) void alertError(t.notSaved, textOf(lang, result.message));
                else onChange();
              });
            }}
          >
            <option value="available">{t.available}</option>
            <option value="occupied">{t.occupied}</option>
            <option value="closed">{t.closed}</option>
          </select>
          <label className="field">
            <span>{slot.hasPhoto ? t.replacePhoto : t.bayPhoto}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={(event) => void onFile(event.target.files?.[0] ?? null)}
            />
          </label>
          {slot.hasPhoto ? (
            <button type="button" className="linkish" disabled={busy} onClick={() => void onRemovePhoto()}>{t.removePhoto}</button>
          ) : null}
          <button
            type="button"
            className="linkish"
            onClick={() => {
              void (async () => {
                const confirmed = await alertConfirm(t.removeBayTitle(slot.code), t.removeBayBody, t.removeBay);
                if (!confirmed) return;
                const result = await removeSlot({ data: slot.id });
                if (!result.ok) void alertError(t.bayNotRemoved, textOf(lang, result.message));
                else {
                  void alertSuccess(t.bayRemoved);
                  onChange();
                }
              })();
            }}
          >
            {t.remove}
          </button>
        </>
      ) : (
        <span className="muted">{slot.status}</span>
      )}
    </article>
  );
}

function BayPhoto({ slotId, code }: { slotId: string; code: string }) {
  const { t } = useI18n();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let revoke = "";
    let cancel = false;
    fetchPrivateFile(`bays/${slotId}`)
      .then((file) => {
        if (cancel) {
          URL.revokeObjectURL(file.url);
          return;
        }
        revoke = file.url;
        setUrl(file.url);
      })
      .catch(() => {
        if (!cancel) setUrl(null);
      });
    return () => {
      cancel = true;
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [slotId]);
  if (!url) return <p className="muted">{t.loadingPhoto}</p>;
  return (
    <button type="button" className="bay-photo-btn" onClick={() => void openPrivateFile(`bays/${slotId}`)}>
      <img className="bay-photo" src={url} alt={t.photoAlt(code)} />
    </button>
  );
}

function LettersPanel() {
  const { t } = useI18n();
  const [rows, setRows] = useState<StaffApplication[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancel = false;
    listStaffApplications()
      .then((result) => {
        if (!cancel) {
          setRows(result.applications);
          setError(null);
          void refreshNavBadges();
        }
      })
      .catch(() => {
        if (!cancel) setError("load");
      });
    return () => {
      cancel = true;
    };
  }, [tick]);

  if (error) {
    return (
      <section className="empty">
        <h2>{t.loadAppsFail}</h2>
        <button type="button" className="btn btn-signal" onClick={() => setTick((value) => value + 1)}>{t.tryAgain}</button>
      </section>
    );
  }
  if (!rows) return <LoadingBlock label={t.loadingApps} />;

  return (
    <section className="stack">
      <header>
        <h2>{t.lettersTitle}</h2>
        <p className="muted">{t.lettersLede}</p>
      </header>
      {rows.length === 0 ? (
        <section className="empty">
          <h2>{t.noneYet}</h2>
          <p>{t.lettersEmpty}</p>
        </section>
      ) : (
        rows.map((row) => <LetterRow key={row.id} row={row} />)
      )}
    </section>
  );
}

function LetterRow({ row }: { row: StaffApplication }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setMessage(null);
    try {
      const token = getBearerToken();
      const response = await fetch(apiUrl(`/api/approval-pack/${encodeURIComponent(row.id)}`), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "same-origin",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error || t.letterBuildFail);
      }
      const blob = await response.blob();
      deliverFile(blob, `surat-tawaran-${row.vehiclePlate.replace(/[^a-zA-Z0-9]+/g, "-") || "parkir"}.pdf`, "application/pdf");
    } catch (err) {
      const text = err instanceof Error ? err.message : t.letterBuildFail;
      setMessage(text);
      void alertError(t.letterBuildFail, text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="app-card stack">
      <div className="spread">
        <div>
          <p className="kicker">{row.slotCode ? `${row.zoneName} · ${row.slotCode}` : t.bayNone}</p>
          <h3>{row.fullName}</h3>
        </div>
        <StatusStamp status={row.status} label={statusText(row.status, t)} />
      </div>
      <p className="meta-line">
        <Plate value={row.vehiclePlate} />
        <span>{uiDate(row.startDate, t)} {t.to} {uiDate(row.endDate, t)} · {uiRm(row.paymentAmount, t)}</span>
      </p>
      <div>
        <button type="button" className="btn btn-signal" disabled={busy} onClick={() => void download()}>
          {busy ? <Spinner /> : null}
          {busy ? t.preparing : t.downloadPdf}
        </button>
      </div>
      {message ? <p className="err">{message}</p> : null}
    </article>
  );
}

function ApplicationsPanel({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useI18n();
  const [rows, setRows] = useState<StaffApplication[] | null>(null);
  const [slots, setSlots] = useState<AssignableSlot[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "pending" | "accepted" | "rejected" | "ended" | "ending">("all");

  useEffect(() => {
    let cancel = false;
    listStaffApplications()
      .then((result) => {
        if (!cancel) {
          setRows(result.applications);
          setSlots(result.slots);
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

  if (error) {
    return (
      <section className="empty">
        <h2>{t.loadAppsFail}</h2>
        <button type="button" className="btn btn-signal" onClick={() => setTick((value) => value + 1)}>{t.tryAgain}</button>
      </section>
    );
  }
  if (!rows) return <LoadingBlock label={t.loadingApps} />;

  const q = query.trim().toLowerCase();
  const visible = rows.filter((row) => {
    if (filter === "ending" && !endingThisMonth(row.endDate, row.status)) return false;
    if (filter !== "all" && filter !== "ending" && row.status !== filter) return false;
    if (!q) return true;
    const hay = `${row.fullName} ${row.vehiclePlate} ${row.slotCode} ${row.zoneName} ${row.applicantEmail}`.toLowerCase();
    return hay.includes(q);
  });
  const endingCount = rows.filter((row) => endingThisMonth(row.endDate, row.status)).length;

  return (
    <div className="stack">
      <div className="row">
        <label className="field grow">
          <span>{t.searchApps}</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.searchAppsPh} />
        </label>
      </div>
      <div className="tabs" role="tablist" aria-label="Filter applications">
        {(
          [
            ["all", t.all],
            ["pending", t.pending],
            ["accepted", t.accepted],
            ["ending", t.endingMonth(endingCount)],
            ["ended", t.ended],
            ["rejected", t.rejected],
          ] as ["all" | "pending" | "accepted" | "rejected" | "ended" | "ending", string][]
        ).map(([id, label]) => (
          <button key={id} type="button" className={filter === id ? "is-on" : ""} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <section className="empty">
          <h2>{t.noneYet}</h2>
          <p>{t.studentsEmpty}</p>
        </section>
      ) : visible.length === 0 ? (
        <section className="empty">
          <h2>{t.filterEmpty}</h2>
          <p>{t.filterEmptyBody}</p>
        </section>
      ) : (
        visible.map((row) => (
          <ReviewCard key={row.id} row={row} slots={slots} isAdmin={isAdmin} onChange={() => setTick((value) => value + 1)} />
        ))
      )}
    </div>
  );
}

function ReviewCard({
  row,
  slots,
  isAdmin,
  onChange,
}: {
  row: StaffApplication;
  slots: AssignableSlot[];
  isAdmin: boolean;
  onChange: () => void;
}) {
  const { t, lang } = useI18n();
  const quote = rentalQuote(row.startDate, row.endDate);
  const [amount, setAmount] = useState(row.paymentAmount ?? quote?.amount ?? "");
  const [slotId, setSlotId] = useState(row.slotId ?? "");
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reasonId = `reject-reason-${row.id}`;

  useEffect(() => {
    setSlotId(row.slotId ?? "");
  }, [row.slotId]);

  useEffect(() => {
    setAmount(row.paymentAmount ?? rentalQuote(row.startDate, row.endDate)?.amount ?? "");
  }, [row.paymentAmount, row.startDate, row.endDate]);

  async function act(action: "accept" | "reject" | "mark_paid" | "set_amount" | "attach_letter" | "assign_slot", letterPath?: string) {
    if (action === "reject") {
      const why = reason.trim();
      const problem = !why
        ? "Write a reason for the applicant"
        : why.length > REJECT_REASON_MAX
          ? "Keep the reason to 500 characters or fewer"
          : null;
      if (problem) {
        setReasonError(textOf(lang, problem));
        document.getElementById(reasonId)?.focus();
        return;
      }
      const confirmed = await alertConfirm(t.rejectTitle, t.rejectBody, t.reject, { danger: true });
      if (!confirmed) return;
    }
    if (action === "mark_paid") {
      const confirmed = await alertConfirm(t.paidTitle, t.paidBody, t.markPaid);
      if (!confirmed) return;
    }
    setBusy(true);
    const result = await reviewApplication({
      data: {
        applicationId: row.id,
        action,
        amount: amount.trim() || undefined,
        letterPath,
        slotId: action === "accept" || action === "assign_slot" ? slotId : undefined,
        reason: action === "reject" ? reason.trim() : undefined,
      },
    });
    setBusy(false);
    if (!result.ok) {
      void alertError(t.notSaved, textOf(lang, result.message));
      return;
    }
    const done: Record<typeof action, string> = {
      accept: t.acceptedDone,
      reject: t.rejectedDone,
      mark_paid: t.paidDone,
      set_amount: t.amountDone,
      attach_letter: t.letterDone,
      assign_slot: t.bayDone,
    };
    void refreshNavBadges();
    const mailed = action === "accept" || action === "reject" || action === "mark_paid" || action === "attach_letter";
    if (result.mailWarning) {
      void alertError(t.mailFail, result.mailWarning);
    } else {
      void alertSuccess(done[action], mailed ? t.emailed : undefined);
    }
    onChange();
  }

  async function onLetter(file: File | null) {
    if (!file) return;
    setBusy(true);
    try {
      const letterPath = await uploadPrivateFile(file, "letter", row.id);
      setBusy(false);
      await act("attach_letter", letterPath);
    } catch (err) {
      setBusy(false);
      void alertError(t.uploadFailed, err instanceof Error ? textOf(lang, err.message) : t.uploadFailed);
    }
  }

  return (
    <article className="app-card stack">
      <div className="spread">
        <div>
          <p className="kicker">{row.slotCode ? `${row.zoneName} · ${row.slotCode}` : t.bayNone}</p>
          <h3>{row.fullName}</h3>
        </div>
        <StatusStamp status={row.status} label={statusText(row.status, t)} />
      </div>
      {row.purgedAt ? <p className="notice">{t.purgedNotice}</p> : null}
      {endingThisMonth(row.endDate, row.status) ? <p className="notice">{t.endingNotice}</p> : null}
      {row.status === "rejected" && row.rejectReason ? (
        <div className="reject-reason">
          <strong>{t.rejectReason}</strong>
          <p>{row.rejectReason}</p>
        </div>
      ) : null}
      <dl className="facts">
        <div><dt>{t.email}</dt><dd>{row.applicantEmail}</dd></div>
        <div><dt>{t.phone}</dt><dd>{row.phone}</dd></div>
        <div className="span-2"><dt>{t.address}</dt><dd>{row.address}</dd></div>
        <div><dt>{t.plate}</dt><dd><Plate value={row.vehiclePlate} /></dd></div>
        <div><dt>{t.model}</dt><dd>{row.vehicleModel}</dd></div>
        <div><dt>{t.color}</dt><dd>{row.vehicleColor}</dd></div>
        <div><dt>{t.startDate}</dt><dd>{uiDate(row.startDate, t)}</dd></div>
        <div><dt>{t.endDate}</dt><dd>{uiDate(row.endDate, t)}</dd></div>
        <div><dt>{t.payment}</dt><dd>{uiRm(row.paymentAmount, t)} · <span className={`pay-status pay-${row.paymentStatus}`}>{payText(row.paymentStatus, t)}</span></dd></div>
      </dl>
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
        {row.receiptPath ? <DocButton path={row.receiptPath} label={t.receipt} /> : null}
        {row.letterPath ? <DocButton path={row.letterPath} label={t.viewLetter} /> : null}
      </div>
      {isAdmin && row.status === "pending" ? (
        <div className="row">
          <label className="field">
            <span>{t.bay}</span>
            <select value={slotId} onChange={(event) => setSlotId(event.target.value)} required>
              <option value="">{t.chooseBay}</option>
              {slots.map((slot) => (
                <option key={slot.id} value={slot.id}>{slot.label}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t.amountRm}</span>
            <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="80.00" />
            {quote ? <small className="hint">{t.suggested(quote.days, quote.amount)}</small> : null}
          </label>
          <button type="button" className="btn btn-signal" disabled={busy} onClick={() => void act("accept")}>{busy ? <Spinner /> : null}{t.accept}</button>
        </div>
      ) : null}
      {isAdmin && row.status === "pending" ? (
        <div className="reject-row">
          <label className="field" htmlFor={reasonId}>
            <span>{t.rejectReason}</span>
            <textarea
              id={reasonId}
              value={reason}
              rows={3}
              maxLength={REJECT_REASON_MAX}
              aria-invalid={reasonError ? true : undefined}
              aria-describedby={`${reasonId}-hint${reasonError ? ` ${reasonId}-err` : ""}`}
              onChange={(event) => {
                setReason(event.target.value);
                if (reasonError) setReasonError(null);
              }}
            />
            <small className="hint reason-hint" id={`${reasonId}-hint`}>
              <span>{t.rejectReasonHint}</span>
              <span aria-hidden="true">{t.rejectReasonCount(reason.length, REJECT_REASON_MAX)}</span>
            </small>
            {reasonError ? <small className="err" id={`${reasonId}-err`} role="alert">{reasonError}</small> : null}
          </label>
          <button type="button" className="btn btn-cone" disabled={busy} onClick={() => void act("reject")}>{busy ? <Spinner /> : null}{t.reject}</button>
        </div>
      ) : null}
      {isAdmin && row.status === "accepted" ? (
        <div className="row">
          <label className="field">
            <span>{t.assignBay}</span>
            <select value={slotId} onChange={(event) => setSlotId(event.target.value)}>
              <option value="">{t.chooseBay}</option>
              {row.slotId && !slots.some((slot) => slot.id === row.slotId) ? (
                <option value={row.slotId}>{row.zoneName} · {row.slotCode}</option>
              ) : null}
              {slots.map((slot) => (
                <option key={slot.id} value={slot.id}>{slot.label}</option>
              ))}
            </select>
          </label>
          <button type="button" className="btn btn-signal" disabled={busy || !slotId || slotId === row.slotId} onClick={() => void act("assign_slot")}>
            {busy ? <Spinner /> : null}
            {t.assignBay}
          </button>
        </div>
      ) : null}
      {isAdmin && row.status === "accepted" && row.paymentStatus !== "paid" ? (
        <div className="row">
          <label className="field">
            <span>{t.amountRm}</span>
            <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
            {quote ? <small className="hint">{t.suggestedShort(quote.days, quote.amount)}</small> : null}
          </label>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void act("set_amount")}>{busy ? <Spinner /> : null}{t.setAmount}</button>
          <button type="button" className="btn btn-signal" disabled={busy || !row.receiptPath} onClick={() => void act("mark_paid")}>
            {busy ? <Spinner /> : null}
            {t.markPaid}
          </button>
        </div>
      ) : null}
      {isAdmin && row.paymentStatus === "paid" ? (
        <label className="field">
          <span>{t.letterPdf}</span>
          <input
            type="file"
            accept="application/pdf"
            disabled={busy}
            onChange={(event) => void onLetter(event.target.files?.[0] ?? null)}
          />
        </label>
      ) : null}
      <PermitHistory events={row.events} />
    </article>
  );
}

function UsersPanel() {
  const { reload, user } = useMe();
  const { t, lang } = useI18n();
  const [users, setUsers] = useState<StaffUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancel = false;
    listUsers()
      .then((result) => {
        if (!cancel) {
          setUsers(result.users);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (cancel) return;
        const text = err instanceof Error ? err.message : "";
        setError(text === "Forbidden" ? t.usersForbidden : t.usersFail);
      });
    return () => {
      cancel = true;
    };
  }, [tick]);

  async function onRole(userId: string, role: Role, name: string) {
    const confirmed = await alertConfirm(t.roleTitle(name, roleText(role, t)), t.roleBody, t.saveRole);
    if (!confirmed) {
      setTick((value) => value + 1);
      return;
    }
    const result = await assignRole({ data: { userId, role } });
    if (!result.ok) {
      void alertError(t.roleNotSaved, textOf(lang, result.message));
      setTick((value) => value + 1);
      return;
    }
    void alertSuccess(t.roleSaved, t.roleNow(name, roleText(role, t)));
    if (userId === user?.id) reload();
    setTick((value) => value + 1);
  }

  async function onDelete(person: StaffUser) {
    const confirmed = await alertConfirm(t.deletePersonTitle(person.name), t.deletePersonBody, t.deletePerson);
    if (!confirmed) return;
    const result = await deletePerson({ data: person.id });
    if (!result.ok) {
      void alertError(t.personNotDeleted, textOf(lang, result.message));
      return;
    }
    void alertSuccess(t.personDeleted, person.name);
    setTick((value) => value + 1);
  }

  if (error) {
    return (
      <section className="empty">
        <h2>{t.usersTitle}</h2>
        <p>{error}</p>
      </section>
    );
  }
  if (!users) return <LoadingBlock label={t.loadingUsers} />;

  return (
    <section className="panel">
      <h2>{t.usersTitle}</h2>
      <p className="muted">{t.usersLede}</p>
      <div className="user-list">
        {users.map((person) => (
          <div className="user-row" key={person.id}>
            <div>
              <strong>{person.name}</strong>
              {person.id === user?.id ? <span className="badge">{t.you}</span> : null}
              <p className="meta-line">{person.email}</p>
            </div>
            <span className="muted">{person.role ? roleText(person.role, t) : t.noRole}</span>
            <label className="field">
              <span>{t.assign}</span>
              <select
                value={person.role ?? "applicant"}
                onChange={(event) => void onRole(person.id, event.target.value as Role, person.name)}
              >
                <option value="applicant">{t.applicant}</option>
                <option value="viewer">{t.viewer}</option>
                <option value="admin">{t.admin}</option>
              </select>
            </label>
            {person.id === user?.id ? (
              <span />
            ) : (
              <button
                type="button"
                className="icon-btn"
                aria-label={t.deletePerson}
                onClick={() => void onDelete(person)}
              >
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M9 3h6l1 2h4v2H4V5h4l1-2zm1 6h2v9h-2V9zm4 0h2v9h-2V9zM7 9h2v9H7V9zm-1 12h12a2 2 0 0 0 2-2V9H4v10a2 2 0 0 0 2 2z"
                  />
                </svg>
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
