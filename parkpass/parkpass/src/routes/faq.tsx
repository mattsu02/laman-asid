import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/info-page";
import { pageMeta } from "@/lib/parkpass/schema";

export const Route = createFileRoute("/faq")({
  head: () =>
    pageMeta(
      "Frequently asked questions — Laman ASiD",
      "How to apply, pay, see a bay, and receive an approval letter on Laman ASiD.",
    ),
  component: () => <InfoPage page="faq" />,
});
