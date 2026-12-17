import { useEffect, useSyncExternalStore } from "react";
import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import { authMiddleware } from "@/lib/auth/middleware";

/**
 * Counts behind the red badges on the tabs. Each one means "something here
 * needs you", never just "something happened":
 * - parkStaff: pending parking applications plus receipts to confirm (parking admins)
 * - parkMine: the person's accepted permits still waiting for a receipt
 * - niagaStaff: Ruang Niaga applications waiting for a decision (Niaga admins)
 * - niagaMine: Niaga decisions the applicant has not opened yet
 */
export type NavBadges = {
  parkStaff: number;
  parkMine: number;
  niagaStaff: number;
  niagaMine: number;
};

export const EMPTY_BADGES: NavBadges = { parkStaff: 0, parkMine: 0, niagaStaff: 0, niagaMine: 0 };

export const getNavBadges = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<NavBadges> => {
    const sql = await getSql();
    const rows = await sql<{
      park_staff: number | string;
      park_mine: number | string;
      niaga_staff: number | string;
      niaga_mine: number | string;
    }>`select * from nav_badges(${context.userId})`;
    const row = rows[0];
    if (!row) return EMPTY_BADGES;
    return {
      parkStaff: Number(row.park_staff) || 0,
      parkMine: Number(row.park_mine) || 0,
      niagaStaff: Number(row.niaga_staff) || 0,
      niagaMine: Number(row.niaga_mine) || 0,
    };
  });

/** The applicant opened Ruang Niaga › My applications: their decisions are read. */
export const markNiagaSeen = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ cleared: number }> => {
    const sql = await getSql();
    const rows = await sql<{ n: number | string }>`select niaga_mark_seen(${context.userId}) as n`;
    return { cleared: Number(rows[0]?.n) || 0 };
  });

// ---------------------------------------------------------------------------
// Client store: one copy of the counts for the whole page, so the tab bars and
// the browser tab title agree, and any screen can ask for a refresh after it
// changes something (a decision, a receipt) without waiting for the next poll.

const REFRESH_MS = 60_000;

let current: NavBadges = EMPTY_BADGES;
let owner: string | null = null;
let inFlight: Promise<void> | null = null;
let again = false;
const listeners = new Set<() => void>();

function publish(next: NavBadges) {
  if (
    next.parkStaff === current.parkStaff &&
    next.parkMine === current.parkMine &&
    next.niagaStaff === current.niagaStaff &&
    next.niagaMine === current.niagaMine
  ) {
    return;
  }
  current = next;
  for (const listener of listeners) listener();
}

/** Fetch the counts again now. Safe to call often: overlapping calls collapse into one. */
export function refreshNavBadges(): Promise<void> {
  if (!owner) return Promise.resolve();
  if (inFlight) {
    again = true;
    return inFlight;
  }
  const forUser = owner;
  inFlight = getNavBadges()
    .then((next) => {
      if (owner === forUser) publish(next);
    })
    .catch(() => {
      // A failed count is not worth an error on screen; keep the last numbers.
    })
    .finally(() => {
      inFlight = null;
      if (again) {
        again = false;
        void refreshNavBadges();
      }
    });
  return inFlight;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The live counts for the signed-in person. Mount it once (the app shell);
 * other components read the same numbers. Refreshes on sign-in, when the
 * browser tab regains focus, and every minute while the tab is visible.
 */
export function useNavBadges(userId: string | null): NavBadges {
  useEffect(() => {
    owner = userId;
    if (!userId) {
      publish(EMPTY_BADGES);
      return;
    }
    void refreshNavBadges();
    const onFocus = () => {
      if (document.visibilityState === "visible") void refreshNavBadges();
    };
    const timer = window.setInterval(onFocus, REFRESH_MS);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [userId]);
  return useSyncExternalStore(subscribe, () => current, () => EMPTY_BADGES);
}

/** How a count is written on a badge. */
export function badgeText(count: number): string {
  return count > 99 ? "99+" : String(count);
}
