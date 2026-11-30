import { NextResponse } from "next/server";
import { isPortfolioOwner, portalClient, portalOrigin } from "@/lib/portal-auth";
import { portalPath } from "@/lib/portal-path";
import { clientAddress, portfolioRateLimit } from "@/lib/portfolio-rate-limit";

export async function GET(request: Request) {
  const origin = portalOrigin();
  if (!origin) return new Response("Portal unavailable.", { status: 503 });
  const redirect = (query = "") => NextResponse.redirect(new URL(portalPath(query), origin), {
    status: 303, headers: { "Cache-Control": "private, no-store" },
  });
  const code = new URL(request.url).searchParams.get("code");
  if (!code || code.length > 256) return redirect("?status=denied");

  const limit = await portfolioRateLimit("oauth-callback", clientAddress(request.headers), 12, 100);
  if (limit !== "allowed") return redirect(`?status=${limit}`);
  const client = await portalClient(true);
  if (!client) return redirect("?status=unavailable");

  const { data, error } = await client.auth.exchangeCodeForSession(code);
  if (error) return redirect("?status=denied");
  if (!isPortfolioOwner(data.user)) {
    await client.auth.signOut({ scope: "local" });
    return redirect("?status=denied");
  }
  return redirect();
}
