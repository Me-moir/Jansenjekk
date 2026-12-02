import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

const liveFrameOrigins = [
  "https://rank-track-snowy.vercel.app",
  "https://comelec-comet.vercel.app",
  "https://www.notusregalia.tech",
  ...(process.env.NEXT_PUBLIC_WORK_LIVE_ORIGINS ?? "")
    .split(/[\s,]+/)
    .map((pair) => pair.split("=")[1])
    .filter((origin): origin is string => Boolean(origin && URL.canParse(origin)))
    .map((origin) => new URL(origin).origin),
];

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  `frame-src https://challenges.cloudflare.com ${Array.from(new Set(liveFrameOrigins)).join(" ")}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

// An https PORTAL_ORIGIN puts the owner portal at the root of its own host
// (src/proxy.ts maps it onto app/portal); locally it stays under /portal.
const portalHost = (() => {
  const origin = process.env.PORTAL_ORIGIN;
  if (!origin || !URL.canParse(origin)) return "";
  const url = new URL(origin);
  return url.protocol === "https:" ? url.hostname : "";
})();
const portfolioUrl = [
  process.env.NEXT_PUBLIC_SITE_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`,
].find((value): value is string => Boolean(value && URL.canParse(value)));

// Sitemap <lastmod>: the last commit that touched each page's own sources, read
// at build time (the runtime has no git). Shared chrome (layout, footer, nav) is
// left out on purpose, so a header tweak doesn't mark every page as changed.
const sitemapSources: Record<string, string[]> = {
  "/": ["src/app/page.tsx", "src/components/home", "src/content/home.ts", "src/content/captures.ts", "src/content/captures.json"],
  "/work": ["src/app/work/page.tsx", "src/components/work", "src/content/projects.ts", "src/content/tours.ts"],
  "/work/[slug]": ["src/app/work/[slug]/page.tsx", "src/components/work/CaseStudy.tsx", "src/components/work/CaseStudy.module.css", "src/content/projects.ts"],
  "/about": ["src/app/about", "src/components/about", "src/components/ui/hover-preview.tsx"],
  "/contact": ["src/app/contact", "src/components/contact"],
  "/privacy": ["src/app/privacy", "src/components/privacy"],
};
const buildTime = new Date().toISOString();
const sourceDates = Object.fromEntries(
  Object.entries(sitemapSources).map(([route, paths]) => {
    try {
      const date = execFileSync("git", ["log", "-1", "--format=%cI", "--", ...paths], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      return [route, date ? new Date(date).toISOString() : buildTime];
    } catch {
      return [route, buildTime];
    }
  }),
);

const allowedDevOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(/[\s,]+/)
  .filter(Boolean);

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_PORTAL_HOST: portalHost,
    NEXT_PUBLIC_PORTFOLIO_URL: portfolioUrl ? new URL(portfolioUrl).origin : "",
    SITEMAP_SOURCE_DATES: JSON.stringify(sourceDates),
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Pin the workspace root so a stray lockfile higher up isn't picked up.
  turbopack: { root: __dirname },
  // Opt-in for LAN phone testing via ALLOWED_DEV_ORIGINS (e.g. "192.168.1.50").
  ...(allowedDevOrigins.length > 0 ? { allowedDevOrigins } : {}),
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        source: "/portal/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
    ];
  },
  // The desktop used to live at /projects.
  async redirects() {
    return [
      { source: "/projects", destination: "/work", permanent: true },
      // The rankings site was listed as PRESTIGE before the portal got its own case study.
      { source: "/work/prestige", destination: "/work/ranktrack", permanent: true },
    ];
  },
};

export default nextConfig;
