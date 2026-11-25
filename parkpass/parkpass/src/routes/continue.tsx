import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { consumeNext } from "@/lib/parkpass/next-path";
import { Spinner } from "@/components/spinner";
import { pageMeta } from "@/lib/parkpass/schema";

export const Route = createFileRoute("/continue")({
  head: () =>
    pageMeta(
      "Finishing sign-in — ParkPass",
      "ParkPass is finishing your sign-in and sending you back to the page you came from.",
    ),
  component: ContinuePage,
});

function ContinuePage() {
  const { user, isPending } = useCurrentUserState();
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    if (isPending) return;
    if (!user) {
      setGaveUp(true);
      return;
    }
    const next = consumeNext();
    window.location.replace(next);
  }, [isPending, user]);

  if (gaveUp) {
    return (
      <section className="empty">
        <h2>Sign-in did not finish</h2>
        <p>The gate did not receive a session. Try again from the sign-in page.</p>
        <Link to="/login" className="btn btn-signal">
          Back to sign in
        </Link>
      </section>
    );
  }

  return (
    <section className="state-screen" role="status">
      <Spinner size="lg" />
      <p className="kicker">Gatehouse</p>
      <h1>Checking your pass</h1>
      <p className="muted">Sending you back to where you started.</p>
    </section>
  );
}
