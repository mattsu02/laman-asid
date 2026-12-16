import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { consumeNext } from "@/lib/parkpass/next-path";
import { Spinner } from "@/components/spinner";
import { pageMeta } from "@/lib/parkpass/schema";
import { useI18n } from "@/lib/parkpass/i18n";

export const Route = createFileRoute("/continue")({
  head: () =>
    pageMeta(
      "Finishing sign-in — Laman ASiD",
      "Laman ASiD is finishing your sign-in and sending you back to the page you came from.",
    ),
  component: ContinuePage,
});

function ContinuePage() {
  const { user, isPending } = useCurrentUserState();
  const { t } = useI18n();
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
        <h2>{t.continueFailTitle}</h2>
        <p>{t.continueFail}</p>
        <Link to="/login" className="btn btn-signal">
          {t.backSignIn}
        </Link>
      </section>
    );
  }

  return (
    <section className="state-screen" role="status">
      <Spinner size="lg" />
      <p className="kicker">Laman ASiD</p>
      <h1>{t.checking}</h1>
    </section>
  );
}
