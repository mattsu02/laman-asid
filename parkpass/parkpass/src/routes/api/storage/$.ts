import { createFileRoute } from "@tanstack/react-router";
import { handleStorage } from "@/lib/parkpass/storage.server";

export const Route = createFileRoute("/api/storage/$")({
  server: {
    handlers: {
      GET: ({ request }) => handleStorage(request),
      POST: ({ request }) => handleStorage(request),
    },
  },
});
