import { useState, type FormEvent } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { authClient } from "@/lib/auth/client";
import { Spinner } from "@/components/spinner";
import { pageMeta } from "@/lib/parkpass/schema";
import { useI18n } from "@/lib/parkpass/i18n";

export const Route = createFileRoute("/forgot-password")({
  head: () =>
    pageMeta(
      "Reset your password — Laman ASiD",
      "Get a link by email to choose a new Laman ASiD password.",
    ),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      // The answer is the same whether or not the account exists, so this page
      // can't be used to find out who has an account.
      await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: "/reset-password",
      });
    } catch {
      // Same message on network errors: nothing here should reveal accounts.
    }
    setBusy(false);
    setSent(true);
  }

  if (sent) {
    return (
      <section className="ticket stack" role="status">
        <p className="kicker">Laman ASiD</p>
        <h1>{t.resetSentTitle}</h1>
        <p className="lede">{t.resetSent}</p>
        <Link to="/login" className="btn btn-ghost">
          {t.backSignIn}
        </Link>
      </section>
    );
  }

  return (
    <section className="ticket stack">
      <p className="kicker">Laman ASiD</p>
      <h1>{t.forgotTitle}</h1>
      <p className="lede">{t.forgotLede}</p>
      <form className="stack" onSubmit={onSubmit}>
        <label className="field">
          <span>{t.email}</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <button type="submit" className="btn btn-signal" disabled={busy}>
          {busy ? <Spinner /> : null}
          {busy ? t.working : t.sendResetLink}
        </button>
      </form>
      <p className="muted">
        <Link to="/login">{t.backSignIn}</Link>
      </p>
    </section>
  );
}
