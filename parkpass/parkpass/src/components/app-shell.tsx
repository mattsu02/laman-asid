import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useRouterState } from "@tanstack/react-router";
import { Moon, Sun } from "lucide-react";
import { footerCopy } from "@/lib/parkpass/footer-copy";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState, type AppUser } from "@/lib/auth/use-current-user";
import { bootstrapMe } from "@/lib/parkpass/api";
import { niagaMe } from "@/lib/niaga/api";
import { stashNext } from "@/lib/parkpass/next-path";
import { Spinner } from "@/components/spinner";
import { NavBadge, NavDot } from "@/components/nav-badge";
import { useNavBadges } from "@/lib/nav-badges";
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
          message === "Unauthorized" || message.includes("Unauthorized") ? "expired" : "load",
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

type Module = "home" | "parkir" | "niaga" | "none";

/** Which module a path belongs to. The module decides the accent colour. */
export function moduleOf(pathname: string): Module {
  if (pathname === "/laman") return "home";
  if (pathname.startsWith("/niaga")) return "niaga";
  if (
    pathname === "/parkir" ||
    pathname === "/applications" ||
    pathname.startsWith("/admin") ||
    pathname === "/gate" ||
    pathname.startsWith("/verify")
  ) {
    return "parkir";
  }
  return "none";
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { role, authPending, mePending, user } = useMe();
  const { t, lang, setLang } = useI18n();
  const staff = role === "admin" || role === "viewer";
  const module = moduleOf(pathname);
  const niagaStaff = useNiagaStaff(user?.id ?? null);
  const ms = lang === "ms";
  const badges = useNavBadges(user?.id ?? null);
  const parkTotal = badges.parkStaff + badges.parkMine;
  const niagaTotal = badges.niagaStaff + badges.niagaMine;
  const waiting = (count: number) => (ms ? `${count} menunggu` : `${count} waiting`);
  const attention = ms ? "perlu perhatian" : "needs attention";
  useTitleCount(parkTotal + niagaTotal);

  useEffect(() => {
    document.body.dataset.module = module;
  }, [module]);

  useEffect(() => {
    if (pathname !== "/parkir") return;
    if (authPending || !user || mePending || !role || staff) return;
    if (!isNewAccount(user.createdAt) || guideSeen(user.id)) return;
    void applicantGuide(t, user.id);
  }, [pathname, authPending, mePending, user, role, staff, t]);

  const here = (match: boolean) => (match ? "page" : undefined);

  return (
    <div className="shell">
      <a href="#main" className="skip-link">
        {t.skipToContent}
      </a>
      <header className="topbar">
        <Link to="/" className="brand">
          <img src="/logo.png" alt="" className="brand-logo" width={36} height={36} />
          <span>
            <span className="brand-word">Laman ASiD</span>
            <small>{t.brandSub}</small>
          </span>
        </Link>
        <nav className="nav" aria-label={ms ? "Modul" : "Modules"}>
          {user ? (
            <Link to="/laman" aria-current={here(module === "home")}>
              {ms ? "Laman saya" : "My page"}
            </Link>
          ) : null}
          <Link to="/parkir" aria-current={here(module === "parkir")} className="mod-link">
            <span className="mod-dot is-parkir" aria-hidden="true" />
            <span className="mod-label">
              {ms ? "Parkir" : "Parking"}
              <NavDot on={parkTotal > 0} srText={attention} />
            </span>
          </Link>
          <Link to="/niaga" aria-current={here(module === "niaga")} className="mod-link">
            <span className="mod-dot is-niaga" aria-hidden="true" />
            <span className="mod-label">
              Ruang Niaga
              <NavDot on={niagaTotal > 0} srText={attention} />
            </span>
          </Link>
        </nav>
        <div className="account">
          <ThemeSwitch />
          <div className="lang-switch" role="group" aria-label={t.language}>
            <button
              type="button"
              aria-pressed={lang === "ms"}
              className={lang === "ms" ? "is-on" : ""}
              onClick={() => setLang("ms")}
            >
              BM
            </button>
            <button
              type="button"
              aria-pressed={lang === "en"}
              className={lang === "en" ? "is-on" : ""}
              onClick={() => setLang("en")}
            >
              EN
            </button>
          </div>
          <AuthSlot />
        </div>
      </header>
      {module === "parkir" ? (
        <nav className="subnav" aria-label={ms ? "Parkir" : "Parking"}>
          <div className="subnav-inner">
            <Link
              to="/parkir"
              activeOptions={{ exact: true }}
              aria-current={here(pathname === "/parkir")}
            >
              {t.navApply}
            </Link>
            <Link to="/applications" aria-current={here(pathname === "/applications")}>
              {t.navApps}
              <NavBadge count={badges.parkMine} srText={waiting} />
            </Link>
            {staff ? (
              <Link to="/admin" aria-current={here(pathname.startsWith("/admin"))}>
                {t.navStaff}
                <NavBadge count={badges.parkStaff} srText={waiting} />
              </Link>
            ) : null}
            {staff ? (
              <Link to="/gate" aria-current={here(pathname === "/gate")}>
                {t.navGate}
              </Link>
            ) : (
              <button type="button" className="nav-help" onClick={() => void applicantGuide(t)}>
                {t.navHelp}
              </button>
            )}
          </div>
        </nav>
      ) : null}
      {module === "niaga" ? (
        <nav className="subnav" aria-label="Ruang Niaga">
          <div className="subnav-inner">
            <Link
              to="/niaga"
              activeOptions={{ exact: true }}
              aria-current={here(pathname === "/niaga")}
            >
              {ms ? "Permohonan saya" : "My applications"}
              <NavBadge count={badges.niagaMine} srText={(n) => (ms ? `${n} keputusan baharu` : `${n} new ${n === 1 ? "decision" : "decisions"}`)} />
            </Link>
            <Link
              to="/niaga/apply"
              activeOptions={{ exact: true }}
              aria-current={here(pathname === "/niaga/apply")}
            >
              {ms ? "Mohon tapak" : "Apply for a lot"}
            </Link>
            {niagaStaff ? (
              <Link to="/niaga/admin" aria-current={here(pathname.startsWith("/niaga/admin"))}>
                {ms ? "Pentadbiran" : "Staff"}
                <NavBadge count={badges.niagaStaff} srText={waiting} />
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}
      <main id="main" tabIndex={-1} className="page">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

const TITLE_COUNT = /^\(\d+\+?\) /;

/**
 * Puts the total in the browser tab title, "(4) Laman ASiD", so staff notice
 * new work from another tab. Route changes rewrite the title, so it watches
 * the <title> element and adds the count back.
 */
function useTitleCount(total: number) {
  useEffect(() => {
    const prefix = total > 0 ? `(${total > 99 ? "99+" : total}) ` : "";
    const apply = () => {
      const base = document.title.replace(TITLE_COUNT, "");
      const next = prefix + base;
      if (document.title !== next) document.title = next;
    };
    apply();
    const head = document.head;
    const observer = new MutationObserver(apply);
    observer.observe(head, { subtree: true, childList: true, characterData: true });
    return () => {
      observer.disconnect();
      document.title = document.title.replace(TITLE_COUNT, "");
    };
  }, [total]);
}

/** Whether the signed-in person has a Ruang Niaga staff role. */
function useNiagaStaff(userId: string | null): boolean {
  const [staff, setStaff] = useState(false);
  useEffect(() => {
    if (!userId) {
      setStaff(false);
      return;
    }
    let cancel = false;
    niagaMe()
      .then((me) => {
        if (!cancel) setStaff(me.role !== "none");
      })
      .catch(() => {
        if (!cancel) setStaff(false);
      });
    return () => {
      cancel = true;
    };
  }, [userId]);
  return staff;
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
      aria-label={t.darkMode}
    >
      <span className="theme-knob" aria-hidden="true">
        {theme === "dark" ? <Moon size={18} strokeWidth={2} /> : <Sun size={18} strokeWidth={2} />}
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
        <p className="foot-brand">
          <img src="/logo.png" alt="" />
          <span className="foot-copy">{copy.rights}</span>
        </p>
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
      <p className="kicker">Laman ASiD</p>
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
        <Link to="/parkir" className="btn btn-signal">
          {t.backLot}
        </Link>
      </section>
    );
  }
  return <>{children}</>;
}
