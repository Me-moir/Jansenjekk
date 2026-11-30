"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { getPortalOwner, portalClient, portalOrigin } from "@/lib/portal-auth";
import { portalPath } from "@/lib/portal-path";
import { PORTFOLIO_TAG } from "@/lib/portfolio-content";
import { clientAddress, portfolioRateLimit } from "@/lib/portfolio-rate-limit";
import { portfolioSchema } from "@/lib/portfolio-schema";
import { portfolioDatabase } from "@/lib/supabase-server";

export async function signIn() {
  const origin = portalOrigin();
  const client = await portalClient(true);
  if (!origin || !client) redirect(portalPath("?status=unavailable"));
  const limit = await portfolioRateLimit("oauth-start", clientAddress(await headers()), 8, 100);
  if (limit !== "allowed") redirect(portalPath(`?status=${limit}`));

  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: new URL(portalPath("/callback"), origin).href,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect(portalPath("?status=unavailable"));
  redirect(data.url);
}

export async function signOut() {
  const client = await portalClient(true);
  if (client) await client.auth.signOut({ scope: "local" });
  redirect(portalPath());
}

export async function savePortfolio(input: unknown, revision: number) {
  const owner = await getPortalOwner();
  if (!owner) return { message: "Your session has expired. Sign in again." };
  if (!Number.isSafeInteger(revision) || revision < 0 || revision >= 2_147_483_647) {
    return { message: "Invalid version. Reload the portal." };
  }
  const checked = portfolioSchema.safeParse(input);
  if (!checked.success) {
    const issue = checked.error.issues[0];
    return { message: `${issue.path.join(".") || "Portfolio"}: ${issue.message}` };
  }
  if (Buffer.byteLength(JSON.stringify(checked.data)) > 400_000) {
    return { message: "This update is too large." };
  }

  const limit = await portfolioRateLimit("publish", owner.id, 40, 40);
  if (limit !== "allowed") return { message: limit === "limited" ? "Too many edits. Try again shortly." : "Publishing is temporarily unavailable." };
  const db = portfolioDatabase();
  if (!db) return { message: "Publishing is temporarily unavailable." };

  const updates = { document: checked.data, revision: revision + 1, updated_at: new Date().toISOString() };
  const result = revision === 0
    ? await db.from("portfolio_content").insert({ id: 1, ...updates }).select("revision").single()
    : await db.from("portfolio_content").update(updates).eq("id", 1).eq("revision", revision).select("revision").maybeSingle();

  if (result.error?.code === "23505" || (!result.error && !result.data)) {
    return { message: "This version has changed. Reload before publishing to avoid overwriting newer edits." };
  }
  if (result.error) return { ok: false as const, message: "Could not publish. Your edits are still here." };
  updateTag(PORTFOLIO_TAG);
  return { ok: true as const, message: "Changes published to the live portfolio.", revision: revision + 1 };
}
