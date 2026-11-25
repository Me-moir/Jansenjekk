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
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  `frame-src ${Array.from(new Set(liveFrameOrigins)).join(" ")}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const allowedDevOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(/[\s,]+/)
  .filter(Boolean);

const nextConfig: NextConfig = {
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
