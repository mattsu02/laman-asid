import { useEffect, useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { RequireAuth, RequireStaff, useMe } from "@/components/app-shell";
import { PermitHistory } from "@/components/permit-history";
import { getBearerToken } from "@/lib/auth/client";
import { DocButton, PrivateImage, StoredFile } from "@/components/file-bits";
import { LoadingBlock, Spinner } from "@/components/spinner";
import {
  assignRole,
  listStaffApplications,
  listStaffZones,
  listUsers,
  qrStatus,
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
import { endingThisMonth, formatDate, formatRm, paymentLabel, roleLabel, statusLabel } from "@/lib/parkpass/format";
import { pageMeta, zoneSchema, type Role, type SlotStatus } from "@/lib/parkpass/schema";
import { alertConfirm, alertError, alertSuccess } from "@/lib/parkpass/alert";

type Tab = "zones" | "applications" | "letters" | "qr" | "users";

export const Route = createFileRoute("/admin")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } => {
    const tab = search.tab;
    if (tab === "zones" || tab === "applications" || tab === "letters" || tab === "qr" || tab === "users") return { tab };
    return {};
  },
  head: () =>
    pageMeta(
      "Staff desk — ParkPass",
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
  const search = Route.useSearch();
  const isAdmin = role === "admin";
  const tab = (search.tab === "users" || search.tab === "letters") && !isAdmin ? "applications" : (search.tab ?? "applications");

  return (
    <section className="stack">
      <header>
        <p className="kicker">{isAdmin ? "Admin" : "Viewer"}</p>
        <h1>Staff desk</h1>
        {!isAdmin ? <p className="muted">You can read applications, documents, and letters. Nothing here can be changed.</p> : null}
      </header>
      <nav className="tabs" aria-label="Staff sections">
        <TabLink tab="applications" current={tab}>Applications</TabLink>
        {isAdmin ? <TabLink tab="letters" current={tab}>Approval letter generation</TabLink> : null}
        <TabLink tab="zones" current={tab}>Zones & slots</TabLink>
        <TabLink tab="qr" current={tab}>Payment QR</TabLink>
        {isAdmin ? <TabLink tab="users" current={tab}>Users & roles</TabLink> : null}
      </nav>
      {tab === "zones" ? <ZonesPanel isAdmin={isAdmin} /> : null}
      {tab === "applications" ? <ApplicationsPanel isAdmin={isAdmin} /> : null}
      {tab === "letters" && isAdmin ? <LettersPanel /> : null}
      {tab === "qr" ? <QrPanel isAdmin={isAdmin} /> : null}
      {tab === "users" && isAdmin ? <UsersPanel /> : null}
    </section>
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
        if (!cancel) setError("Couldn't load buildings.");
      });
    return () => {
      cancel = true;
    };
  }, [tick]);

  if (error) {
    return (
      <section className="empty">
        <h2>Couldn't load buildings</h2>
        <button type="button" className="btn btn-signal" onClick={() => setTick((value) => value + 1)}>Try again</button>
      </section>
    );
  }
  if (!zones) return <LoadingBlock label="Loading buildings…" />;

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
      void alertError("Check the building", parsed.error.issues[0]?.message ?? "Check the building");
      return;
    }
    setBusy(true);
    const result = await saveZone({ data: parsed.data });
    setBusy(false);
    if (!result.ok) {
      void alertError("Building not saved", result.message);
      return;
    }
    setName("");
    void alertSuccess("Building added", result.keptExtra ? "Slots with applications were kept." : undefined);
    onSaved();
  }

  return (
    <form className="zone-card stack" onSubmit={onSubmit}>
      <h3>Add a building</h3>
      <div className="form-grid two">
        <label className="field"><span>Dorm</span><input value={dormName} onChange={(event) => setDormName(event.target.value)} required /></label>
        <label className="field"><span>Building number</span><input inputMode="numeric" value={buildingNumber} onChange={(event) => setBuildingNumber(event.target.value)} required /></label>
        <label className="field"><span>Name</span><input value={name} onChange={(event) => setName(event.target.value)} placeholder="Dahlia 4" required /></label>
        <label className="field"><span>Slots</span><input inputMode="numeric" value={slotCount} onChange={(event) => setSlotCount(event.target.value)} required /></label>
      </div>
      <button type="submit" className="btn btn-signal" disabled={busy}>{busy ? <Spinner /> : null}{busy ? "Saving…" : "Create building"}</button>
    </form>
  );
}

function ZoneEditor({ zone, isAdmin, onChange }: { zone: StaffZone; isAdmin: boolean; onChange: () => void }) {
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
      void alertError("Check the building", parsed.error.issues[0]?.message ?? "Check the building");
      return;
    }
    setBusy(true);
    const result = await saveZone({ data: parsed.data });
    setBusy(false);
    if (!result.ok) {
      void alertError("Building not saved", result.message);
      return;
    }
    void alertSuccess(
      "Building saved",
      result.keptExtra
        ? "Existing bays were kept, including ones that still have applications."
        : "Existing bays were kept.",
    );
    onChange();
  }

  async function onDelete() {
    const confirmed = await alertConfirm("Delete this building?", "Its bays go with it. This cannot be undone.", "Delete building");
    if (!confirmed) return;
    setBusy(true);
    const result = await removeZone({ data: zone.id });
    setBusy(false);
    if (!result.ok) {
      void alertError("Building not deleted", result.message);
      return;
    }
    void alertSuccess("Building deleted");
    onChange();
  }

  return (
    <form className="zone-card stack" onSubmit={onSave}>
      <div className="spread">
        <h3>{zone.name}</h3>
        <span className="muted">{zone.slots.length} slots</span>
      </div>
      {isAdmin ? (
        <div className="form-grid two">
          <label className="field"><span>Dorm</span><input value={dormName} onChange={(event) => setDormName(event.target.value)} /></label>
          <label className="field"><span>Building number</span><input value={buildingNumber} onChange={(event) => setBuildingNumber(event.target.value)} /></label>
          <label className="field"><span>Name</span><input value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label className="field"><span>Slot count</span><input value={slotCount} onChange={(event) => setSlotCount(event.target.value)} /></label>
        </div>
      ) : (
        <p className="muted">{zone.dormName} · building {zone.buildingNumber}</p>
      )}
      <div className="slot-admin">
        {zone.slots.map((slot) => (
          <SlotBay key={slot.id} slot={slot} isAdmin={isAdmin} onChange={onChange} />
        ))}
      </div>
      {isAdmin ? (
        <div className="row">
          <button type="submit" className="btn btn-signal" disabled={busy}>{busy ? <Spinner /> : null}{busy ? "Saving…" : "Save building"}</button>
          <button type="button" className="btn btn-cone" disabled={busy} onClick={() => void onDelete()}>{busy ? <Spinner /> : null}Delete building</button>
        </div>
      ) : null}
    </form>
  );
}

function SlotBay({ slot, isAdmin, onChange }: { slot: StaffSlot; isAdmin: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false);

  async function onFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    try {
      await uploadPrivateFile(file, "bay", slot.id);
      void alertSuccess("Bay photo saved", slot.code);
      onChange();
    } catch (err) {
      void alertError("Photo not saved", err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function onRemovePhoto() {
    const confirmed = await alertConfirm(`Remove the photo for ${slot.code}?`, "The bay stays. Only the picture is removed.", "Remove photo");
    if (!confirmed) return;
    const result = await removeBayPhoto({ data: slot.id });
    if (!result.ok) void alertError("Photo not removed", result.message);
    else {
      void alertSuccess("Photo removed");
      onChange();
    }
  }

  return (
    <article>
      <strong>{slot.code}</strong>
      {slot.hasPhoto ? <BayPhoto slotId={slot.id} code={slot.code} /> : <p className="muted">No photo</p>}
      {slot.held ? <span className="badge">Permit linked</span> : null}
      {isAdmin ? (
        <>
          <select
            aria-label={`Status for bay ${slot.code}`}
            value={slot.status}
            onChange={(event) => {
              const status = event.target.value as SlotStatus;
              void updateSlotStatus({ data: { slotId: slot.id, status } }).then((result) => {
                if (!result.ok) void alertError("Bay not updated", result.message);
                else onChange();
              });
            }}
          >
            <option value="available">Available</option>
            <option value="occupied">Occupied</option>
            <option value="closed">Closed</option>
          </select>
          <label className="field">
            <span>{slot.hasPhoto ? "Replace photo" : "Bay photo"}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={(event) => void onFile(event.target.files?.[0] ?? null)}
            />
          </label>
          {slot.hasPhoto ? (
            <button type="button" className="linkish" disabled={busy} onClick={() => void onRemovePhoto()}>Remove photo</button>
          ) : null}
          <button
            type="button"
            className="linkish"
            onClick={() => {
              void (async () => {
                const confirmed = await alertConfirm(`Remove ${slot.code}?`, "Only remove a bay that is not needed.", "Remove bay");
                if (!confirmed) return;
                const result = await removeSlot({ data: slot.id });
                if (!result.ok) void alertError("Bay not removed", result.message);
                else {
                  void alertSuccess("Bay removed");
                  onChange();
                }
              })();
            }}
          >
            Remove
          </button>
        </>
      ) : (
        <span className="muted">{slot.status}</span>
      )}
    </article>
  );
}

function BayPhoto({ slotId, code }: { slotId: string; code: string }) {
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
  if (!url) return <p className="muted">Loading photo…</p>;
  return (
    <button type="button" className="bay-photo-btn" onClick={() => void openPrivateFile(`bays/${slotId}`)}>
      <img className="bay-photo" src={url} alt={`Photo of bay ${code}`} />
    </button>
  );
}

function LettersPanel() {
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
        }
      })
      .catch(() => {
        if (!cancel) setError("Couldn't load applications.");
      });
    return () => {
      cancel = true;
    };
  }, [tick]);

  if (error) {
    return (
      <section className="empty">
        <h2>Couldn't load applications</h2>
        <button type="button" className="btn btn-signal" onClick={() => setTick((value) => value + 1)}>Try again</button>
      </section>
    );
  }
  if (!rows) return <LoadingBlock label="Loading applications…" />;

  return (
    <section className="stack">
      <header>
        <h2>Approval letter generation</h2>
        <p className="muted">
          Download one PDF to print. It starts with the offer letter filled from the application, then the licence, insurance, road tax, identification card, and receipt when those files were uploaded.
        </p>
      </header>
      {rows.length === 0 ? (
        <section className="empty">
          <h2>No applications yet</h2>
          <p>When students apply, you can generate the letter from here.</p>
        </section>
      ) : (
        rows.map((row) => <LetterRow key={row.id} row={row} />)
      )}
    </section>
  );
}

function LetterRow({ row }: { row: StaffApplication }) {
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
        throw new Error(payload?.error || "Could not build the approval letter");
      }
      const blob = await response.blob();
      deliverFile(blob, `surat-tawaran-${row.vehiclePlate.replace(/[^a-zA-Z0-9]+/g, "-") || "parkir"}.pdf`, "application/pdf");
    } catch (err) {
      const text = err instanceof Error ? err.message : "Could not build the approval letter";
      setMessage(text);
      void alertError("Could not build the approval letter", text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="app-card stack">
      <div className="spread">
        <div>
          <p className="kicker">{row.slotCode ? `${row.zoneName} · ${row.slotCode}` : "Bay not assigned yet"}</p>
          <h3>{row.fullName}</h3>
        </div>
        <span className={row.status === "rejected" ? "stamp stamp-cone" : "stamp"}>{statusLabel(row.status)}</span>
      </div>
      <p className="meta-line">
        {row.vehiclePlate} · {formatDate(row.startDate)} to {formatDate(row.endDate)} · {formatRm(row.paymentAmount)}
      </p>
      <div>
        <button type="button" className="btn btn-signal" disabled={busy} onClick={() => void download()}>
          {busy ? <Spinner /> : null}
          {busy ? "Preparing…" : "Download PDF"}
        </button>
      </div>
      {message ? <p className="err">{message}</p> : null}
    </article>
  );
}

function ApplicationsPanel({ isAdmin }: { isAdmin: boolean }) {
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
        if (!cancel) setError("Couldn't load applications.");
      });
    return () => {
      cancel = true;
    };
  }, [tick]);

  if (error) {
    return (
      <section className="empty">
        <h2>Couldn't load applications</h2>
        <button type="button" className="btn btn-signal" onClick={() => setTick((value) => value + 1)}>Try again</button>
      </section>
    );
  }
  if (!rows) return <LoadingBlock label="Loading applications…" />;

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
          <span>Search name, plate, or bay</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, plate, PL 14T" />
        </label>
      </div>
      <div className="tabs" role="tablist" aria-label="Filter applications">
        {([
          ["all", "All"],
          ["pending", "Pending"],
          ["accepted", "Accepted"],
          ["ending", endingCount ? `Ending this month (${endingCount})` : "Ending this month"],
          ["ended", "Ended"],
          ["rejected", "Rejected"],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" className={filter === id ? "is-on" : ""} onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <section className="empty">
          <h2>No applications yet</h2>
          <p>When students apply, their permits show up here.</p>
        </section>
      ) : visible.length === 0 ? (
        <section className="empty">
          <h2>No matches</h2>
          <p>Try another name, plate, bay, or filter.</p>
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
  const [amount, setAmount] = useState(row.paymentAmount ?? "");
  const [slotId, setSlotId] = useState(row.slotId ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSlotId(row.slotId ?? "");
  }, [row.slotId]);

  async function act(action: "accept" | "reject" | "mark_paid" | "set_amount" | "attach_letter" | "assign_slot", letterPath?: string) {
    if (action === "reject") {
      const confirmed = await alertConfirm("Reject this application?", "The applicant will see it as rejected.", "Reject");
      if (!confirmed) return;
    }
    if (action === "mark_paid") {
      const confirmed = await alertConfirm("Mark this payment as paid?", "Do this only after the receipt is correct.", "Mark paid");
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
      },
    });
    setBusy(false);
    if (!result.ok) {
      void alertError("Not saved", result.message);
      return;
    }
    const done: Record<typeof action, string> = {
      accept: "Application accepted",
      reject: "Application rejected",
      mark_paid: "Payment marked as paid",
      set_amount: "Amount saved",
      attach_letter: "Approval letter uploaded",
      assign_slot: "Parking bay assigned",
    };
    void alertSuccess(done[action]);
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
      void alertError("Upload failed", err instanceof Error ? err.message : "Upload failed");
    }
  }

  return (
    <article className="app-card stack">
      <div className="spread">
        <div>
          <p className="kicker">{row.slotCode ? `${row.zoneName} · ${row.slotCode}` : "Bay not assigned yet"}</p>
          <h3>{row.fullName}</h3>
        </div>
        <span className={row.status === "rejected" || row.status === "ended" ? "stamp stamp-cone" : "stamp"}>{statusLabel(row.status)}</span>
      </div>
      {endingThisMonth(row.endDate, row.status) ? <p className="notice">Ending this month</p> : null}
      <dl className="facts">
        <div><dt>Email</dt><dd>{row.applicantEmail}</dd></div>
        <div><dt>Phone</dt><dd>{row.phone}</dd></div>
        <div className="span-2"><dt>Address</dt><dd>{row.address}</dd></div>
        <div><dt>Plate</dt><dd>{row.vehiclePlate}</dd></div>
        <div><dt>Model</dt><dd>{row.vehicleModel}</dd></div>
        <div><dt>Color</dt><dd>{row.vehicleColor}</dd></div>
        <div><dt>Starts</dt><dd>{formatDate(row.startDate)}</dd></div>
        <div><dt>Ends</dt><dd>{formatDate(row.endDate)}</dd></div>
        <div><dt>Payment</dt><dd>{formatRm(row.paymentAmount)} · {paymentLabel(row.paymentStatus)}</dd></div>
      </dl>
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
        {row.receiptPath ? <DocButton path={row.receiptPath} label="Receipt" /> : null}
        {row.letterPath ? <DocButton path={row.letterPath} label="Approval letter" /> : null}
      </div>
      {isAdmin && row.status === "pending" ? (
        <div className="row">
          <label className="field">
            <span>Parking bay</span>
            <select value={slotId} onChange={(event) => setSlotId(event.target.value)} required>
              <option value="">Choose a bay</option>
              {slots.map((slot) => (
                <option key={slot.id} value={slot.id}>{slot.label}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Amount (RM)</span>
            <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="50.00" />
          </label>
          <button type="button" className="btn btn-signal" disabled={busy} onClick={() => void act("accept")}>{busy ? <Spinner /> : null}Accept</button>
          <button type="button" className="btn btn-cone" disabled={busy} onClick={() => void act("reject")}>{busy ? <Spinner /> : null}Reject</button>
        </div>
      ) : null}
      {isAdmin && row.status === "accepted" ? (
        <div className="row">
          <label className="field">
            <span>Assign parking bay</span>
            <select value={slotId} onChange={(event) => setSlotId(event.target.value)}>
              <option value="">Choose a bay</option>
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
            Assign bay
          </button>
        </div>
      ) : null}
      {isAdmin && row.status === "accepted" && row.paymentStatus !== "paid" ? (
        <div className="row">
          <label className="field">
            <span>Amount (RM)</span>
            <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
          </label>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void act("set_amount")}>{busy ? <Spinner /> : null}Set amount</button>
          <button type="button" className="btn btn-signal" disabled={busy || !row.receiptPath} onClick={() => void act("mark_paid")}>
            {busy ? <Spinner /> : null}
            Mark paid
          </button>
        </div>
      ) : null}
      {isAdmin && row.paymentStatus === "paid" ? (
        <label className="field">
          <span>Approval letter PDF</span>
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

function QrPanel({ isAdmin }: { isAdmin: boolean }) {
  const [ready, setReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancel = false;
    qrStatus()
      .then((result) => {
        if (!cancel) setReady(result.qrReady);
      })
      .catch(() => {
        if (!cancel) void alertError("Couldn't check the QR code");
      });
    return () => {
      cancel = true;
    };
  }, [tick]);

  async function onFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    try {
      await uploadPrivateFile(file, "qr");
      void alertSuccess("QR updated");
      setTick((value) => value + 1);
    } catch (err) {
      void alertError("Upload failed", err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel stack">
      <h2>Payment QR</h2>
      <p className="muted">One code for every accepted permit. Applicants pay this amount externally, in RM.</p>
      {ready === null ? <LoadingBlock label="Checking QR…" /> : ready ? <PrivateImage path="qr/payment" alt="Campus payment QR code" /> : <p className="notice">QR not set yet</p>}
      {isAdmin ? (
        <label className="field">
          <span>Upload or replace</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => void onFile(event.target.files?.[0] ?? null)} />
        </label>
      ) : null}
    </section>
  );
}

function UsersPanel() {
  const { reload, user } = useMe();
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
        setError(text === "Forbidden" ? "Only an admin can assign roles." : "Couldn't load users.");
      });
    return () => {
      cancel = true;
    };
  }, [tick]);

  async function onRole(userId: string, role: Role, name: string) {
    const confirmed = await alertConfirm(`Change ${name} to ${roleLabel(role)}?`, "Only an admin can assign roles.", "Save role");
    if (!confirmed) {
      setTick((value) => value + 1);
      return;
    }
    const result = await assignRole({ data: { userId, role } });
    if (!result.ok) {
      void alertError("Role not saved", result.message);
      setTick((value) => value + 1);
      return;
    }
    void alertSuccess("Role saved", `${name} is now ${roleLabel(role)}.`);
    if (userId === user?.id) reload();
    setTick((value) => value + 1);
  }

  if (error) {
    return (
      <section className="empty">
        <h2>Users & roles</h2>
        <p>{error}</p>
      </section>
    );
  }
  if (!users) return <LoadingBlock label="Loading users…" />;

  return (
    <section className="panel">
      <h2>Users & roles</h2>
      <p className="muted">Roles live in the protected user_roles table. The college always keeps at least one admin.</p>
      <div className="user-list">
        {users.map((person) => (
          <div className="user-row" key={person.id}>
            <div>
              <strong>{person.name}</strong>
              {person.id === user?.id ? <span className="badge">You</span> : null}
              <p className="meta-line">{person.email}</p>
            </div>
            <span className="muted">{person.role ? roleLabel(person.role) : "No role yet"}</span>
            <label className="field">
              <span>Assign</span>
              <select
                value={person.role ?? "applicant"}
                onChange={(event) => void onRole(person.id, event.target.value as Role, person.name)}
              >
                <option value="applicant">Applicant</option>
                <option value="viewer">Viewer</option>
                <option value="admin">Admin</option>
              </select>
            </label>
          </div>
        ))}
      </div>
    </section>
  );
}
