import { useEffect, useRef, useState } from "react";
import { badgeText } from "@/lib/nav-badges";

/**
 * Red count pill after a tab label. Renders nothing at zero. The number is
 * hidden from screen readers in favour of a sentence ("4 waiting"), so the
 * tab is read as "Staff desk, 4 waiting". It pops once when the count rises.
 */
export function NavBadge({ count, srText }: { count: number; srText: (count: number) => string }) {
  const previous = useRef(count);
  const [bump, setBump] = useState(0);

  useEffect(() => {
    if (count > previous.current) setBump((value) => value + 1);
    previous.current = count;
  }, [count]);

  if (count <= 0) return null;
  return (
    <>
      <span key={bump} className={bump ? "nav-badge is-up" : "nav-badge"} aria-hidden="true">
        {badgeText(count)}
      </span>
      <span className="sr-only">, {srText(count)}</span>
    </>
  );
}

/** Small red dot on a module tab when something inside it has a count. */
export function NavDot({ on, srText }: { on: boolean; srText: string }) {
  if (!on) return null;
  return (
    <>
      <span className="nav-dot" aria-hidden="true" />
      <span className="sr-only">, {srText}</span>
    </>
  );
}
