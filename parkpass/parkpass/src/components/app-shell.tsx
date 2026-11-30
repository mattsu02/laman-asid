import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useRouterState } from "@tanstack/react-router";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState, type AppUser } from "@/lib/auth/use-current-user";
import { bootstrapMe } from "@/lib/parkpass/api";
import { stashNext } from "@/lib/parkpass/next-path";
import { Spinner } from "@/components/spinner";
import { applicantGuide, guideSeen } from "@/lib/parkpass/guide";
import type { Role } from "@/lib/parkpass/schema";

type MeContextValue = {
  authPending: boolean;
  user: AppUser | null;
  role: Role | null;
  mePending: boolean;
  sessionError: string | null;
  reload: () => void;
};

const MeContext = createContext<MeContextValue | null>(null);

export function MeProvider({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  const [role, setRole] = useState<Role | null>(null);
  const [mePending, setMePending] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const userId = user?.id;

  useEffect(() => {
    if (isPending) return;
    if (!userId) {
      setRole(null);
      setMePending(false);
      setSessionError(null);
      return;
    }
    let cancel = false;
    setMePending(true);
    bootstrapMe()
      .then((me) => {
        if (cancel) return;
        setRole(me.role);
        setSessionError(null);
      })
      .catch((err: unknown) => {
        if (cancel) return;
        const message = err instanceof Error ? err.message : "";
        setRole(null);
        setSessionError(
          message === "Unauthorized" || message.includes("Unauthorized")
            ? "Your session expired. Sign in again to continue."
            : "We couldn't load your account. Refresh and try again.",
        );
      })
      .finally(() => {
        if (!cancel) setMePending(false);
      });
    return () => {
      cancel = true;
    };
  }, [isPending, userId, tick]);

  return (
    <MeContext.Provider
      value={{
        authPending: isPending,
        user,
        role,
        mePending,
        sessionError,
        reload: () => setTick((value) => value + 1),
      }}
    >
      {children}
    </MeContext.Provider>
  );
}

export function useMe() {
  const value = useContext(MeContext);
  if (!value) throw new Error("Account context is missing");
  return value;
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { role, authPending, mePending, user } = useMe();
  const staff = role === "admin" || role === "viewer";

  useEffect(() => {
    if (authPending) return;
    if (user && (mePending || !role)) return;
    if (staff) return;
    if (guideSeen()) return;
    void applicantGuide();
  }, [authPending, mePending, user, role, staff]);

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true">P</span>
          <span>
            <span className="brand-word">PARKPASS</span>
            <small>Campus bays</small>
          </span>
        </Link>
        <nav className="nav" aria-label="Primary">
          <Link to="/" aria-current={pathname === "/" ? "page" : undefined}>
            Apply
          </Link>
          <Link
            to="/applications"
            aria-current={pathname === "/applications" ? "page" : undefined}
          >
            My applications
          </Link>
          {staff ? (
            <Link to="/admin" aria-current={pathname.startsWith("/admin") ? "page" : undefined}>
              Staff desk
            </Link>
          ) : null}
          {staff ? (
            <Link to="/gate" aria-current={pathname === "/gate" ? "page" : undefined}>
              Gate list
            </Link>
          ) : (
            <button type="button" className="nav-help" onClick={() => void applicantGuide()}>
              How to apply
            </button>
          )}
        </nav>
        <AuthSlot />
      </header>
      <main className="page">{children}</main>
      <p className="site-foot">Permits are reviewed by campus staff. Payments are in RM.</p>
    </div>
  );
}

function AuthSlot() {
  const { authPending, user } = useMe();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || authPending) {
    return (
      <div className="auth-skeleton" aria-hidden="true">
        <Spinner />
      </div>
    );
  }
  if (!user) {
    return (
      <Link to="/login" className="btn btn-signal">
        Sign in
      </Link>
    );
  }
  return (
    <div className="account">
      <UserButton />
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <div className="state-screen" role="status">
      <Spinner size="lg" />
      <p className="kicker">ParkPass</p>
      <h1>{label}</h1>
    </div>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { authPending, user, mePending, sessionError } = useMe();
  const href = useRouterState({ select: (s) => s.location.href });
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || authPending || (user && mePending && !sessionError)) {
    return <Loading label="Checking your pass" />;
  }
  if (sessionError) {
    return (
      <section className="empty">
        <h2>Session expired</h2>
        <p>{sessionError}</p>
        <Link to="/login" className="btn btn-signal">
          Sign in
        </Link>
      </section>
    );
  }
  if (!user) {
    stashNext(href);
    return <Navigate to="/login" />;
  }
  return <>{children}</>;
}

export function RequireStaff({ children }: { children: ReactNode }) {
  const { role } = useMe();
  if (role !== "admin" && role !== "viewer") {
    return (
      <section className="empty">
        <h2>Staff only</h2>
        <p>This desk is for admins and viewers. Applicants stay on the lot map.</p>
        <Link to="/" className="btn btn-signal">
          Back to the lot
        </Link>
      </section>
    );
  }
  return <>{children}</>;
}
