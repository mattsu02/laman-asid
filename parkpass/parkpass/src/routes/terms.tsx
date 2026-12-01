import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/info-page";
import { pageMeta } from "@/lib/parkpass/schema";

export const Route = createFileRoute("/terms")({
  head: () =>
    pageMeta(
      "Terms and conditions — ParkPass",
      "The conditions for sending a campus parking application on ParkPass.",
    ),
  component: () => <InfoPage page="terms" />,
});
