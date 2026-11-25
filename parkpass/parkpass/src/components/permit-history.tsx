import type { AppEvent } from "@/lib/parkpass/api";
import { eventLabel, formatWhen } from "@/lib/parkpass/format";

export function PermitHistory({ events }: { events: AppEvent[] }) {
  if (events.length === 0) return null;
  return (
    <ol className="history">
      {events.map((event, index) => (
        <li key={`${event.at}-${event.action}-${index}`}>
          <strong>{eventLabel(event.action)}</strong>
          <span>
            {event.actorName} · {formatWhen(event.at)}
            {event.detail ? ` · ${event.detail}` : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}
