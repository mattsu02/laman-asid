import { createFileRoute } from "@tanstack/react-router";
import { ApplyForm } from "@/components/apply-form";
import { pageMeta } from "@/lib/parkpass/schema";

export const Route = createFileRoute("/parkir")({
  head: () =>
    pageMeta(
      "Parkir — Laman ASiD",
      "Apply for a parking permit at UiTM Kampus Dengkil. Submit your vehicle details and documents online, pay, and keep your digital permit in one place.",
    ),
  component: Parkir,
});

function Parkir() {
  return <ApplyForm />;
}
