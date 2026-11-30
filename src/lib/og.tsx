import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { site } from "@/content/site";

export const ogSize = { width: 1200, height: 630 };
export const ogContentType = "image/png";

const ink = "#f4f5f8";
const muted = "#a1a1aa";
const crimson = "#a30e20";

/** The share card: graphite field, crimson rule, portrait, and a headline. */
export async function renderOgImage({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  const portrait = await readFile(join(process.cwd(), "public/profile.jpg"));
  const portraitSrc = `data:image/jpeg;base64,${portrait.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#16161a",
          color: ink,
          padding: "72px 80px",
          position: "relative",
        }}
      >
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 16, background: crimson }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 26, color: muted, letterSpacing: 4 }}>
            <div style={{ width: 14, height: 14, borderRadius: 7, background: crimson }} />
            {eyebrow.toUpperCase()}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 760 }}>
            <div style={{ fontSize: title.length > 28 ? 64 : 80, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>
              {title}
            </div>
            <div style={{ fontSize: 30, color: muted, lineHeight: 1.35 }}>{subtitle}</div>
          </div>
          <div style={{ display: "flex", fontSize: 24, color: muted }}>
            {site.name} · {site.city}, {site.country}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain img */}
          <img
            src={portraitSrc}
            width={260}
            height={260}
            alt=""
            style={{ borderRadius: 130, border: `6px solid ${crimson}`, objectFit: "cover" }}
          />
        </div>
      </div>
    ),
    ogSize,
  );
}
