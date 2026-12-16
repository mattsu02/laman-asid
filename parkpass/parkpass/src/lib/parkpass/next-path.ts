const KEY = "parkpass:next";

let latch: { value: string; at: number } | null = null;

export function safeNext(raw: string | null | undefined): string {
  if (!raw) return "/laman";
  const value = raw.startsWith("http://") || raw.startsWith("https://")
    ? safeAbsolute(raw)
    : raw;
  if (!value.startsWith("/")) return "/laman";
  if (value.startsWith("//") || value.startsWith("/\\")) return "/laman";
  if (value.includes("://") || value.includes("\\")) return "/laman";
  const path = value.split(/[?#]/)[0] ?? value;
  if (
    path.startsWith("/login") ||
    path.startsWith("/continue") ||
    path.startsWith("/api") ||
    path.startsWith("/auth")
  ) {
    return "/laman";
  }
  return value;
}

function safeAbsolute(raw: string): string {
  try {
    const url = new URL(raw);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/laman";
  }
}

function isSignInPage(raw: string): boolean {
  const value = raw.startsWith("http://") || raw.startsWith("https://") ? safeAbsolute(raw) : raw;
  const path = value.split(/[?#]/)[0] ?? value;
  return path.startsWith("/login") || path.startsWith("/continue");
}

export function stashNext(raw: string | null | undefined) {
  if (typeof window === "undefined") return;
  // A protected page re-renders once more while the router is already moving
  // to /login. Saving /login then would wipe the page the person was trying to
  // reach, so sign-in pages never replace a saved destination.
  if (raw && isSignInPage(raw)) return;
  latch = null;
  const next = safeNext(raw);
  if (next === "/laman") window.sessionStorage.removeItem(KEY);
  else window.sessionStorage.setItem(KEY, next);
}

export function consumeNext(): string {
  if (typeof window === "undefined") return "/laman";
  const now = Date.now();
  if (latch && now - latch.at < 2000) return latch.value;
  const value = safeNext(window.sessionStorage.getItem(KEY));
  window.sessionStorage.removeItem(KEY);
  latch = { value, at: now };
  return value;
}
