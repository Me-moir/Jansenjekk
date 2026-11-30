import { type NextRequest, NextResponse } from "next/server";
import { makePortalClient, PORTAL_COOKIE } from "@/lib/portal-auth";
import { PORTAL_HOST } from "@/lib/portal-path";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

const isPortalPath = (path: string) => path === "/portal" || path.startsWith("/portal/");
const stripPortal = (path: string) => path.slice("/portal".length) || "/";

export async function proxy(request: NextRequest) {
  const url = request.nextUrl;
  const path = url.pathname;

  if (PORTAL_HOST) {
    const host = (request.headers.get("host") ?? url.host).split(":")[0].toLowerCase();
    if (isPortalPath(path)) {
      // The portal lives at the root of its own host; send old /portal links there.
      return NextResponse.redirect(new URL(`${stripPortal(path)}${url.search}`, `https://${PORTAL_HOST}`), 308);
    }
    if (host !== PORTAL_HOST) return NextResponse.next();
    if (path === "/robots.txt") {
      return new NextResponse("User-agent: *\nDisallow: /\n", {
        headers: { "Content-Type": "text/plain", ...PRIVATE_HEADERS },
      });
    }
    // Shared files and the public media route are served as-is on this host.
    if (path.startsWith("/_next/") || path.startsWith("/media/") || /\.[a-z0-9]+$/i.test(path)) {
      return NextResponse.next();
    }
    const target = url.clone();
    target.pathname = path === "/" ? "/portal" : `/portal${path}`;
    return withSession(request, () => NextResponse.rewrite(target, { request }));
  }

  if (!isPortalPath(path)) return NextResponse.next();
  return withSession(request, () => NextResponse.next({ request }));
}

/** Refreshes the owner's Supabase session cookies when there is one. */
async function withSession(request: NextRequest, respond: () => NextResponse) {
  let response = respond();
  if (request.cookies.getAll().some(({ name }) => name === PORTAL_COOKIE || name.startsWith(`${PORTAL_COOKIE}.`))) {
    const client = makePortalClient(
      () => request.cookies.getAll(),
      (updates) => {
        for (const { name, value } of updates) request.cookies.set(name, value);
        response = respond();
        for (const { name, value, options } of updates) response.cookies.set(name, value, options);
      },
    );
    await client?.auth.getUser();
  }
  for (const [key, value] of Object.entries(PRIVATE_HEADERS)) response.headers.set(key, value);
  return response;
}

export const config = {
  matcher: [
    "/portal",
    "/portal/:path*",
    // Every request on the portal's own host. Keep the pattern in step with PORTAL_ORIGIN.
    { source: "/((?!_next/static|_next/image).*)", has: [{ type: "host", value: "control\\..+" }] },
  ],
};
