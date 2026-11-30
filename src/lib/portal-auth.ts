import "server-only";

import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { cache } from "react";
import { PORTAL_HOST } from "@/lib/portal-path";

const OWNER_EMAIL = "johncenjekktesnado@gmail.com";
export const PORTAL_COOKIE = "portfolio-auth";

export function portalOrigin() {
  const origin = process.env.PORTAL_ORIGIN;
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (url.origin !== origin || (url.protocol !== "https:" && url.origin !== "http://localhost:3000")) return null;
    return url;
  } catch {
    return null;
  }
}

export function portalAuthReady() {
  return Boolean(portalOrigin() && process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY);
}

type CookieInput = { name: string; value: string; options: CookieOptions };
export function makePortalClient(
  getAll: () => { name: string; value: string }[],
  setAll: (updates: CookieInput[]) => void,
) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  const origin = portalOrigin();
  if (!url || !key || !origin) return null;
  return createServerClient(url, key, {
    cookieOptions: { name: PORTAL_COOKIE, path: PORTAL_HOST ? "/" : "/portal", httpOnly: true, secure: origin.protocol === "https:", sameSite: "lax" },
    cookies: { getAll, setAll },
    global: {
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(10_000), cache: "no-store" }),
    },
  });
}

export async function portalClient(writable = false) {
  const jar = await cookies();
  return makePortalClient(
    () => jar.getAll(),
    (updates) => {
      if (writable) {
        for (const { name, value, options } of updates) jar.set(name, value, options);
      }
    },
  );
}

export function isPortfolioOwner(user: User | null) {
  return Boolean(
    user?.email_confirmed_at &&
    user.email?.toLowerCase() === OWNER_EMAIL &&
    user.app_metadata.provider === "google" &&
    user.identities?.some((identity) =>
      identity.provider === "google" &&
      String(identity.identity_data?.email).toLowerCase() === OWNER_EMAIL &&
      identity.identity_data?.email_verified !== false,
    ),
  );
}

export const getPortalOwner = cache(async () => {
  const jar = await cookies();
  if (!jar.getAll().some(({ name }) => name === PORTAL_COOKIE || name.startsWith(`${PORTAL_COOKIE}.`))) return null;
  const client = await portalClient();
  if (!client) return null;
  const { data, error } = await client.auth.getUser();
  return !error && isPortfolioOwner(data.user) ? data.user : null;
});
