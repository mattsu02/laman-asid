import type { AppEvent } from "@/lib/parkpass/api";
import { formatWhen } from "@/lib/parkpass/format";
import { eventText, useI18n } from "@/lib/parkpass/i18n";

export function PermitHistory({ events }: { events: AppEvent[] }) {
  const { t } = useI18n();
  if (events.length === 0) return null;
  return (
    <ol className="history">
      {events.map((event, index) => (
        <li key={`${event.at}-${event.action}-${index}`}>
          <strong>{eventText(event.action, t)}</strong>
          <span>
            {event.actorName} · {formatWhen(event.at)}
            {event.detail ? ` · ${event.detail}` : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}
