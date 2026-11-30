import { ASSET_BUCKET, ASSET_SLOTS, type AssetSlot } from "@/lib/portfolio-schema";
import { portfolioDatabase } from "@/lib/supabase-server";

export async function GET(request: Request, { params }: { params: Promise<{ slot: string }> }) {
  const { slot } = await params;
  if (!ASSET_SLOTS.includes(slot as AssetSlot)) return new Response(null, { status: 404 });
  const db = portfolioDatabase();
  if (!db) return new Response(null, { status: 503 });

  const withName = await db.from("portfolio_assets").select("object_path,file_name").eq("slot", slot).maybeSingle();
  let objectPath: string | null = null;
  let storedName: string | null = null;
  if (!withName.error) {
    objectPath = withName.data?.object_path ?? null;
    storedName = withName.data?.file_name ?? null;
  } else {
    const fallback = await db.from("portfolio_assets").select("object_path").eq("slot", slot).maybeSingle();
    if (fallback.error) return new Response(null, { status: 503 });
    objectPath = fallback.data?.object_path ?? null;
  }
  if (!objectPath) return new Response(null, { status: 404 });
  const file = await db.storage.from(ASSET_BUCKET).download(objectPath);
  if (file.error || !file.data) return new Response(null, { status: 503 });

  const isDocument = slot === "resume" || slot === "cv";
  const inline = new URL(request.url).searchParams.get("inline") === "1";
  const downloadName = (storedName || `${slot}.pdf`).replace(/["\\\r\n]+/g, "");
  return new Response(file.data.stream(), {
    headers: {
      "Content-Type": isDocument ? "application/pdf" : "image/webp",
      "Content-Disposition": isDocument
        ? `${inline ? "inline" : "attachment"}; filename="${downloadName}"`
        : "inline",
      "Cache-Control": inline ? "private, no-store" : "public, max-age=60",
      "Content-Security-Policy": isDocument && inline ? "default-src 'none'; frame-ancestors 'self'" : "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
