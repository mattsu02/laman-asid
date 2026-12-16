import { useState, type FormEvent } from "react";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { authClient } from "@/lib/auth/client";
import { Spinner } from "@/components/spinner";
import { pageMeta } from "@/lib/parkpass/schema";
import { alertSuccess } from "@/lib/parkpass/alert";
import { useI18n } from "@/lib/parkpass/i18n";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>): { token?: string; error?: string } => ({
    ...(typeof search.token === "string" && search.token ? { token: search.token } : {}),
    ...(typeof search.error === "string" && search.error ? { error: search.error } : {}),
  }),
  head: () =>
    pageMeta(
      "Choose a new password — Laman ASiD",
      "Set a new password for your Laman ASiD account.",
    ),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token, error: linkError } = Route.useSearch();
  const router = useRouter();
  const { t } = useI18n();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(Boolean(linkError) || !token);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError(t.passwordShort);
      return;
    }
    if (password !== confirm) {
      setError(t.passwordsDiffer);
      return;
    }
    setBusy(true);
    try {
      const result = await authClient.resetPassword({ newPassword: password, token: token ?? "" });
      if (result.error) {
        setBad(true);
        return;
      }
      await alertSuccess(t.resetDoneTitle, t.resetDone);
      await router.navigate({ to: "/login" });
    } catch {
      setError(t.genericError);
    } finally {
      setBusy(false);
    }
  }

  if (bad) {
    return (
      <section className="ticket stack" role="alert">
        <p className="kicker">Laman ASiD</p>
        <h1>{t.resetBadTitle}</h1>
        <p className="lede">{t.resetBad}</p>
        <Link to="/forgot-password" className="btn btn-signal">
          {t.requestNewLink}
        </Link>
      </section>
    );
  }

  return (
    <section className="ticket stack">
      <p className="kicker">Laman ASiD</p>
      <h1>{t.resetTitle}</h1>
      <p className="lede">{t.resetLede}</p>
      <form className="stack" onSubmit={onSubmit}>
        <label className="field">
          <span>{t.newPassword}</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        <label className="field">
          <span>{t.confirmPassword}</span>
          <input
            type="password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        {error ? <p className="err" role="alert">{error}</p> : null}
        <button type="submit" className="btn btn-signal" disabled={busy}>
          {busy ? <Spinner /> : null}
          {busy ? t.working : t.savePassword}
        </button>
      </form>
    </section>
  );
}
