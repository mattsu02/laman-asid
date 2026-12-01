import type { AppEvent } from "@/lib/parkpass/api";
import { formatWhen } from "@/lib/parkpass/format";
import { eventText, useI18n } from "@/lib/parkpass/i18n";

export function PermitHistory({ events }: { events: AppEvent[] }) {
  const { t } = useI18n();
  if (events.length === 0) return null;
  return (
    <details className="history-fold">
      <summary>
        <span>{t.activity}</span>
        <svg className="history-arrow" viewBox="0 0 24 14" aria-hidden="true">
          <path d="M2.2 1.6h19.6c1.2 0 1.8 1.4.9 2.3L13 13.1a1.4 1.4 0 0 1-2 0L1.3 3.9c-.9-.9-.3-2.3.9-2.3z" />
        </svg>
      </summary>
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
    </details>
  );
}