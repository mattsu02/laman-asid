import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/info-page";
import { pageMeta } from "@/lib/parkpass/schema";

export const Route = createFileRoute("/faq")({
  head: () =>
    pageMeta(
      "Frequently asked questions — ParkPass",
      "How to apply, pay, see a bay, and receive an approval letter on ParkPass.",
    ),
  component: () => <InfoPage page="faq" />,
});
