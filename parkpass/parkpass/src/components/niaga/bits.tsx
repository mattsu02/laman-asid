import { CheckCircle2, Clock, XCircle } from "lucide-react";
import type { NiagaStatus } from "@/lib/niaga/schema";
import { useNiagaCopy } from "@/lib/niaga/i18n";

/** Status label, always icon + words + colour. Reuses the ParkPass stamps. */
export function NiagaStamp({ status }: { status: NiagaStatus }) {
  const { n } = useNiagaCopy();
  const props = { size: 16, strokeWidth: 2.25, "aria-hidden": true } as const;
  const icon =
    status === "approved" ? (
      <CheckCircle2 {...props} />
    ) : status === "rejected" ? (
      <XCircle {...props} />
    ) : (
      <Clock {...props} />
    );
  const tone = status === "approved" ? "accepted" : status === "rejected" ? "rejected" : "pending";
  return (
    <span className={`stamp stamp-${tone}`}>
      {icon}
      {n.status[status]}
    </span>
  );
}

export function rm(value: number): string {
  return `RM ${value.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Plain-text error for a failed call, with the session case named. */
export function loadError(err: unknown): "expired" | "load" {
  const message = err instanceof Error ? err.message : "";
  return message.includes("Unauthorized") ? "expired" : "load";
}
