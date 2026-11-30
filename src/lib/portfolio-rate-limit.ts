import "server-only";

import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { portfolioDatabase } from "./supabase-server";

type LimitResult = "allowed" | "limited" | "unavailable";

export function clientAddress(headers: Headers) {
  // Vercel replaces this header at the edge. For unmanaged hosts, use the shared
  // fallback bucket unless a trusted address source has been configured.
  const forwarded = process.env.VERCEL === "1" ? headers.get("x-vercel-forwarded-for") : null;
  const first = forwarded?.split(",")[0]?.trim() ?? "";
  return isIP(first) ? first : "unknown";
}

export async function portfolioRateLimit(
  scope: string, identity: string, perIdentity: number, total: number,
): Promise<LimitResult> {
  const secret = process.env.PORTFOLIO_RATE_LIMIT_SECRET;
  const db = portfolioDatabase();
  if (!db || !secret || secret.length < 32) return "unavailable";
  // Rotate the identifier every ten minutes, aligned with the database window.
  const bucket = Math.floor(Date.now() / 600_000);
  const subject = createHmac("sha256", secret).update(`${scope}:${bucket}:${identity}`).digest("hex");
  try {
    const { data, error } = await db.rpc("consume_portfolio_limit", {
      p_scope: scope, p_subject: subject, p_subject_limit: perIdentity, p_global_limit: total,
    });
    if (error || typeof data !== "boolean") return "unavailable";
    return data ? "allowed" : "limited";
  } catch {
    return "unavailable";
  }
}
