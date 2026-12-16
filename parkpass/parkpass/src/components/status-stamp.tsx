import { Archive, CheckCircle2, Clock, XCircle } from "lucide-react";
import type { ApplicationStatus } from "@/lib/parkpass/schema";

/** Status pill: label + icon + colour, so status never relies on colour alone. */
export function StatusStamp({ status, label }: { status: ApplicationStatus; label: string }) {
  const props = { size: 16, strokeWidth: 2.25, "aria-hidden": true } as const;
  const icon =
    status === "accepted" ? <CheckCircle2 {...props} />
    : status === "rejected" ? <XCircle {...props} />
    : status === "ended" ? <Archive {...props} />
    : <Clock {...props} />;
  return (
    <span className={`stamp stamp-${status}`}>
      {icon}
      {label}
    </span>
  );
}
