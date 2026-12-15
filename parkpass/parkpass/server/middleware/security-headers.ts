/**
 * Security headers for every response the server renders (pages and API).
 * Static files under /assets are served by Vercel's CDN and skip this, which
 * is fine: the policy matters on HTML documents.
 *
 * Content-Security-Policy notes:
 * - 'unsafe-inline' scripts are needed: TanStack Start streams the page state
 *   in inline <script> tags, and the theme switch runs inline before paint.
 *   The policy still blocks scripts from any other site, plugins, <base> tag
 *   hijacking, and framing by other sites.
 * - grok.com is allowed because the Grok app builder injects its
 *   extensions.js ("Created with Grok") into every page and may embed the app
 *   in its preview frame.
 * - blob: is needed for the document viewer (uploaded IDs/letters are fetched
 *   with the session and shown as blob URLs) and the pdf.js worker.
 *
 * Strict-Transport-Security is not set here: Vercel already sends it
 * (max-age=63072000; includeSubDomains; preload).
 */

const GROK = "https://grok.com https://*.grok.com";

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${GROK}`,
  `style-src 'self' 'unsafe-inline' ${GROK}`,
  `img-src 'self' data: blob: ${GROK} https://*.googleusercontent.com`,
  `font-src 'self' data: ${GROK}`,
  `connect-src 'self' ${GROK}`,
  "worker-src 'self' blob:",
  `frame-src 'self' blob: ${GROK}`,
  "object-src 'self' blob:",
  "base-uri 'self'",
  "form-action 'self'",
  `frame-ancestors 'self' ${GROK}`,
].join("; ");

export const SECURITY_HEADERS: Record<string, string> = {
  "content-security-policy": CONTENT_SECURITY_POLICY,
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
};

interface HeaderEvent {
  res?: { headers?: Headers };
}

function withHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default async function securityHeadersMiddleware(
  event: HeaderEvent,
  next: () => unknown | Promise<unknown>,
): Promise<unknown> {
  // For handlers that return plain values, h3 builds the response from these.
  const pending = event.res?.headers;
  if (pending) {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) pending.set(name, value);
  }
  const result = await next();
  return result instanceof Response ? withHeaders(result) : result;
}
