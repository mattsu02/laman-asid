import { Navigate, createFileRoute } from "@tanstack/react-router";
import { pageMeta } from "@/lib/parkpass/schema";

export const Route = createFileRoute("/apply/$slotId")({
  head: () =>
    pageMeta(
      "Apply for a permit — ParkPass",
      "Parking applications are submitted from the front page.",
    ),
  component: () => <Navigate to="/" />,
});
