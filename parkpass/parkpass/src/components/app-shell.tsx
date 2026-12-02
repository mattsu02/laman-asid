import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useRouterState } from "@tanstack/react-router";
import { footerCopy } from "@/lib/parkpass/footer-copy";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState, type AppUser } from "@/lib/auth/use-current-user";
import { bootstrapMe } from "@/lib/parkpass/api";
import { stashNext } from "@/lib/parkpass/next-path";
import { Spinner } from "@/components/spinner";
import { applicantGuide, guideSeen, isNewAccount } from "@/lib/parkpass/guide";
import { useI18n } from "@/lib/parkpass/i18n";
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
            ? "expired"
            : "load",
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
  const { t, lang, setLang } = useI18n();
  const staff = role === "admin" || role === "viewer";

  useEffect(() => {
    if (authPending || !user || mePending || !role || staff) return;
    if (!isNewAccount(user.createdAt) || guideSeen(user.id)) return;
    void applicantGuide(t, user.id);
  }, [authPending, mePending, user, role, staff, t]);

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand">
          <img src="/logo.png" alt="" className="brand-logo" />
          <span>
            <span className="brand-word">PARKPASS</span>
            <small>{t.brandSub}</small>
          </span>
        </Link>
        <nav className="nav" aria-label="Primary">
          <Link to="/" aria-current={pathname === "/" ? "page" : undefined}>
            {t.navApply}
          </Link>
          <Link
            to="/applications"
            aria-current={pathname === "/applications" ? "page" : undefined}
          >
            {t.navApps}
          </Link>
          {staff ? (
            <Link to="/admin" aria-current={pathname.startsWith("/admin") ? "page" : undefined}>
              {t.navStaff}
            </Link>
          ) : null}
          {staff ? (
            <Link to="/gate" aria-current={pathname === "/gate" ? "page" : undefined}>
              {t.navGate}
            </Link>
          ) : (
            <button type="button" className="nav-help" onClick={() => void applicantGuide(t)}>
              {t.navHelp}
            </button>
          )}
        </nav>
        <div className="account">
          <ThemeSwitch />
          <div className="lang-switch" role="group" aria-label={t.language}>
            <button type="button" className={lang === "en" ? "is-on" : ""} onClick={() => setLang("en")}>EN</button>
            <button type="button" className={lang === "ms" ? "is-on" : ""} onClick={() => setLang("ms")}>BM</button>
          </div>
          <AuthSlot />
        </div>
      </header>
      <main className="page">{children}</main>
      <SiteFooter />
    </div>
  );
}

function ThemeSwitch() {
  const { t } = useI18n();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    const saved = localStorage.getItem("parkpass-theme") === "dark" ? "dark" : "light";
    setTheme(saved);
    document.documentElement.dataset.theme = saved;
  }, []);
  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem("parkpass-theme", next);
  }
  return (
    <button
      type="button"
      className={theme === "dark" ? "theme-switch is-dark" : "theme-switch"}
      onClick={toggle}
      aria-pressed={theme === "dark"}
      aria-label={theme === "dark" ? t.lightMode : t.darkMode}
    >
      <span className="theme-stars" aria-hidden="true">
        <i /><i /><i /><i />
      </span>
      <span className="theme-knob" aria-hidden="true">
        {theme === "dark" ? (
          <svg viewBox="0 0 24 24" width="15" height="15">
            <path fill="#3e4558" d="M15.2 3.2a8.2 8.2 0 1 0 6.4 12.6A6.7 6.7 0 1 1 15.2 3.2z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="16" height="16">
            <circle cx="12" cy="12" r="3.4" fill="#3e4558" />
            <g stroke="#3e4558" strokeWidth="1.7" strokeLinecap="round">
              <path d="M12 3.2v2.2M12 18.6v2.2M3.2 12h2.2M18.6 12h2.2M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6" />
            </g>
          </svg>
        )}
      </span>
    </button>
  );
}

function SiteFooter() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { lang } = useI18n();
  const copy = footerCopy(lang);
  const row = [
    { to: "/faq" as const, label: copy.faqLink },
    { to: "/privacy" as const, label: copy.privacyLink },
    { to: "/terms" as const, label: copy.termsLink },
  ];
  return (
    <footer className="site-footer">
      <div className="foot-inner">
        <p className="foot-copy">{copy.rights}</p>
        <ul className="foot-links">
          {row.map((item) => (
            <li key={item.to}>
              <Link to={item.to} aria-current={pathname === item.to ? "page" : undefined}>
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}

function AuthSlot() {
  const { authPending, user } = useMe();
  const { t } = useI18n();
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
        {t.signIn}
      </Link>
    );
  }
  return <UserButton />;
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
  const { t } = useI18n();
  const href = useRouterState({ select: (s) => s.location.href });
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || authPending || (user && mePending && !sessionError)) {
    return <Loading label={t.checking} />;
  }
  if (sessionError) {
    return (
      <section className="empty">
        <h2>{t.sessionTitle}</h2>
        <p>{sessionError === "load" ? t.accountLoad : t.sessionBody}</p>
        <Link to="/login" className="btn btn-signal">
          {t.signIn}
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
  const { t } = useI18n();
  if (role !== "admin" && role !== "viewer") {
    return (
      <section className="empty">
        <h2>{t.staffOnlyTitle}</h2>
        <p>{t.staffOnlyBody}</p>
        <Link to="/" className="btn btn-signal">
          {t.backLot}
        </Link>
      </section>
    );
  }
  return <>{children}</>;
}
