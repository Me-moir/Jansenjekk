/**
 * Where the owner portal is served. next.config inlines these from PORTAL_ORIGIN:
 * when it is an https origin (e.g. https://control.jansenjekk.com) the portal lives
 * at the root of that host, and the proxy maps it onto app/portal. Locally
 * (http://localhost:3000) the portal stays under /portal on the main site.
 */
export const PORTAL_HOST = process.env.NEXT_PUBLIC_PORTAL_HOST || null;

/** The public portfolio, for links out of the portal. Relative when they share a host. */
export const PORTFOLIO_URL = (PORTAL_HOST && process.env.NEXT_PUBLIC_PORTFOLIO_URL) || "/";

/** A browser-facing portal URL. `path` is "", "?query" or "/sub/path". */
export function portalPath(path = "") {
  if (PORTAL_HOST) return path.startsWith("/") ? path : `/${path}`;
  return `/portal${path}`;
}
