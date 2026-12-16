import { useEffect, useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { authClient } from "@/lib/auth/client";
import { stashNext } from "@/lib/parkpass/next-path";
import { Spinner } from "@/components/spinner";
import { pageMeta } from "@/lib/parkpass/schema";
import { alertError, alertSuccess } from "@/lib/parkpass/alert";
import { textOf, useI18n } from "@/lib/parkpass/i18n";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { next?: string } => {
    if (typeof search.next === "string" && search.next) return { next: search.next };
    return {};
  },
  head: () =>
    pageMeta(
      "Sign in — Laman ASiD",
      "Sign in with Google or email to apply for a college parking permit.",
    ),
  component: LoginPage,
});

function LoginPage() {
  const search = Route.useSearch();
  const { t, lang } = useI18n();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (search.next) stashNext(search.next);
  }, [search.next]);

  async function onGoogle() {
    setError(null);
    if (search.next) stashNext(search.next);
    setBusy(true);
    const result = await authClient.signIn.social({
      provider: "google",
      callbackURL: "/continue",
      errorCallbackURL: "/login",
    });
    if (result.error) {
      const text = result.error.message ?? t.signInFail;
      setError(textOf(lang, text));
      void alertError(t.signInFail, textOf(lang, text));
      setBusy(false);
    }
  }

  async function onEmail(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (search.next) stashNext(search.next);
    if (password.length < 8) {
      setError(t.passwordShort);
      void alertError(t.passwordShortTitle, t.passwordShort);
      return;
    }
    setBusy(true);
    try {
      const result =
        mode === "up"
          ? await authClient.signUp.email({
              name: name.trim() || email.trim(),
              email: email.trim(),
              password,
              callbackURL: "/continue",
            })
          : await authClient.signIn.email({
              email: email.trim(),
              password,
              callbackURL: "/continue",
            });
      if (result.error) {
        const text = result.error.message ?? t.signInFail;
        setError(textOf(lang, text));
        void alertError(mode === "up" ? t.createFail : t.signInFail, textOf(lang, text));
        setBusy(false);
        return;
      }
      await (mode === "up" ? alertSuccess(t.accountCreated, t.verifySent) : alertSuccess(t.signedIn));
      window.location.href = "/continue";
    } catch (err) {
      const text = err instanceof Error ? err.message : t.signInFail;
      setError(textOf(lang, text));
      void alertError(t.signInFail, textOf(lang, text));
      setBusy(false);
    }
  }

  return (
    <section className="ticket stack">
      <p className="kicker">{t.loginKicker}</p>
      <h1>{t.loginTitle}</h1>
      <p className="lede">{t.loginLede}</p>
      <button type="button" className="btn btn-signal" disabled={busy} onClick={() => void onGoogle()}>
        {busy ? <Spinner /> : null}
        {t.signInGoogle}
      </button>
      <p className="muted or-line">{t.or}</p>
      <div className="tabs" role="tablist" aria-label="Email sign-in">
        <button type="button" role="tab" aria-selected={mode === "in"} className={mode === "in" ? "is-on" : ""} onClick={() => setMode("in")}>
          {t.signIn}
        </button>
        <button type="button" role="tab" aria-selected={mode === "up"} className={mode === "up" ? "is-on" : ""} onClick={() => setMode("up")}>
          {t.createAccount}
        </button>
      </div>
      <form className="stack" onSubmit={onEmail}>
        {mode === "up" ? (
          <label className="field">
            <span>{t.fullName}</span>
            <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required />
          </label>
        ) : null}
        <label className="field">
          <span>{t.email}</span>
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
        </label>
        <label className="field">
          <span>{t.password}</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === "up" ? "new-password" : "current-password"}
            minLength={8}
            required
          />
        </label>
        {mode === "in" ? (
          <p className="muted forgot-line">
            <Link to="/forgot-password">{t.forgotLink}</Link>
          </p>
        ) : null}
        {error ? <p className="err" role="alert">{error}</p> : null}
        <button type="submit" className="btn btn-ghost" disabled={busy}>
          {busy ? <Spinner /> : null}
          {busy ? t.working : mode === "up" ? t.createAccount : t.signInEmail}
        </button>
      </form>
    </section>
  );
}
