import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { authClient } from "@/lib/auth/client";
import { stashNext } from "@/lib/parkpass/next-path";
import { Spinner } from "@/components/spinner";
import { pageMeta } from "@/lib/parkpass/schema";
import { alertError, alertSuccess } from "@/lib/parkpass/alert";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { next?: string } => {
    if (typeof search.next === "string" && search.next) return { next: search.next };
    return {};
  },
  head: () =>
    pageMeta(
      "Sign in — ParkPass",
      "Sign in with email to apply for a college parking permit.",
    ),
  component: LoginPage,
});

function LoginPage() {
  const search = Route.useSearch();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (search.next) stashNext(search.next);
  }, [search.next]);

  async function onEmail(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (search.next) stashNext(search.next);
    if (password.length < 8) {
      setError("Use at least 8 characters for the password.");
      void alertError("Password too short", "Use at least 8 characters.");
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
        const text = result.error.message ?? "Could not sign in";
        setError(text);
        void alertError(mode === "up" ? "Could not create the account" : "Could not sign in", text);
        setBusy(false);
        return;
      }
      await alertSuccess(mode === "up" ? "Account created" : "Signed in");
      window.location.href = "/continue";
    } catch (err) {
      const text = err instanceof Error ? err.message : "Could not sign in";
      setError(text);
      void alertError("Could not sign in", text);
      setBusy(false);
    }
  }

  return (
    <section className="ticket stack">
      <p className="kicker">Gatehouse</p>
      <h1>Sign in</h1>
      <p className="lede">Email and password. The first person to create an account becomes the admin.</p>
      <div className="tabs" role="tablist" aria-label="Email sign-in">
        <button type="button" role="tab" aria-selected={mode === "in"} className={mode === "in" ? "is-on" : ""} onClick={() => setMode("in")}>
          Sign in
        </button>
        <button type="button" role="tab" aria-selected={mode === "up"} className={mode === "up" ? "is-on" : ""} onClick={() => setMode("up")}>
          Create account
        </button>
      </div>
      <form className="stack" onSubmit={onEmail}>
        {mode === "up" ? (
          <label className="field">
            <span>Full name</span>
            <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required />
          </label>
        ) : null}
        <label className="field">
          <span>Email</span>
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === "up" ? "new-password" : "current-password"}
            minLength={8}
            required
          />
        </label>
        {error ? <p className="err">{error}</p> : null}
        <button type="submit" className="btn btn-ghost" disabled={busy}>
          {busy ? <Spinner /> : null}
          {busy ? "Working…" : mode === "up" ? "Create account" : "Sign in with email"}
        </button>
      </form>
    </section>
  );
}
