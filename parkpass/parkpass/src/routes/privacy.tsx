import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/info-page";
import { pageMeta } from "@/lib/parkpass/schema";

export const Route = createFileRoute("/privacy")({
  head: () =>
    pageMeta(
      "Security and privacy — ParkPass",
      "What ParkPass stores, who can open the files, and when personal details are deleted.",
    ),
  component: () => <InfoPage page="privacy" />,
});
