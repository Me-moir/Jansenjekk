import { CONTACT_FIELDS, validateContactField, type ContactValues } from "@/lib/contact-form";
import { clientAddress, portfolioRateLimit } from "@/lib/portfolio-rate-limit";

const MAX_REQUEST_LENGTH = 36_000;
const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const fail = (status: number) => Response.json({ ok: false }, { status });

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return fail(415);
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_LENGTH) return fail(413);

  const reader = request.body?.getReader();
  if (!reader) return fail(400);
  let payload: Record<string, unknown>;
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let text = "";
    let bytes = 0;
    let chunk = await reader.read();
    while (!chunk.done) {
      bytes += chunk.value.byteLength;
      if (bytes > MAX_REQUEST_LENGTH) {
        void reader.cancel().catch(() => {});
        return fail(413);
      }
      text += decoder.decode(chunk.value, { stream: true });
      chunk = await reader.read();
    }
    const parsed: unknown = JSON.parse(text + decoder.decode());
    if (typeof parsed !== "object" || parsed === null) return fail(400);
    payload = parsed as Record<string, unknown>;
  } catch {
    return fail(400);
  }

  const id = payload.id;
  if (typeof id !== "string" || !REQUEST_ID.test(id)) return fail(400);
  const fields = {} as ContactValues;
  for (const field of CONTACT_FIELDS) {
    const value = payload[field];
    if (typeof value !== "string" || validateContactField(field, value)) return fail(400);
    fields[field] = value.trim();
  }

  const limit = await portfolioRateLimit("contact", clientAddress(request.headers), 6, 100);
  if (limit === "limited") {
    return Response.json({ ok: false }, { status: 429, headers: { "Retry-After": "600" } });
  }
  if (limit === "unavailable") return fail(503);

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return fail(503);

  try {
    const result = await fetch(new URL("/rest/v1/contact_submissions", url), {
      method: "POST",
      headers: {
        apikey: key,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        id,
        first_name: fields.firstName,
        last_name: fields.lastName,
        email: fields.email,
        reason: fields.reason,
        message: fields.message || null,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (result.ok || (result.status === 409 && (await result.json()).code === "23505")) {
      return Response.json({ ok: true });
    }
    console.error("Contact submission rejected by Supabase", result.status);
  } catch {
    console.error("Contact submission could not reach Supabase");
  }
  return fail(503);
}
