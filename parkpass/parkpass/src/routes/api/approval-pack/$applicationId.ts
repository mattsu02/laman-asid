import { createFileRoute } from "@tanstack/react-router";
import { handleApprovalPack } from "@/lib/parkpass/approval-pack.server";

export const Route = createFileRoute("/api/approval-pack/$applicationId")({
  server: {
    handlers: {
      GET: ({ request, params }) => handleApprovalPack(request, params.applicationId),
    },
  },
});
