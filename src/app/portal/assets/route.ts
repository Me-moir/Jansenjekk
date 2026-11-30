import { revalidateTag } from "next/cache";
import sharp from "sharp";
import { getPortalOwner, portalOrigin } from "@/lib/portal-auth";
import { PORTFOLIO_TAG } from "@/lib/portfolio-content";
import { portfolioRateLimit } from "@/lib/portfolio-rate-limit";
import { ASSET_BUCKET, ASSET_SLOTS, MAX_ASSET_BYTES, type AssetSlot } from "@/lib/portfolio-schema";
import { portfolioDatabase } from "@/lib/supabase-server";

const reply = (body: Record<string, unknown>, status: number) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

const messageReply = (message: string, status: number) => reply({ message }, status);

function sanitizeFileName(raw: string, fallback: string) {
  const cleaned = raw
    .replace(/[/\\]+/g, " ")
    .replace(/[\u0000-\u001f\u007f]+/g, "")
    .trim()
    .slice(0, 255);
  return cleaned || fallback;
}

export async function POST(request: Request) {
  const origin = portalOrigin();
  if (!origin || request.headers.get("origin") !== origin.origin) return messageReply("Invalid origin.", 403);
  const owner = await getPortalOwner();
  if (!owner) return messageReply("Sign in again to upload files.", 401);

  const bytes = Number(request.headers.get("content-length"));
  if (bytes > MAX_ASSET_BYTES + 32_768) return messageReply("Files must be 3 MB or smaller.", 413);
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data;")) return messageReply("Invalid upload.", 415);

  const limit = await portfolioRateLimit("upload", owner.id, 15, 15);
  if (limit !== "allowed") return messageReply("Uploads are temporarily unavailable.", limit === "limited" ? 429 : 503);

  const data = await request.formData().catch(() => null);
  const slot = data?.get("slot") as AssetSlot;
  const file = data?.get("file");
  if (!ASSET_SLOTS.includes(slot) || !(file instanceof File) || !file.size) return messageReply("Select a file to upload.", 400);
  if (file.size > MAX_ASSET_BYTES) return messageReply("Files must be 3 MB or smaller.", 413);

  const isDocument = slot === "resume" || slot === "cv";
  let buffer: Buffer<ArrayBufferLike> = Buffer.from(await file.arrayBuffer());
  if (isDocument) {
    if (file.type !== "application/pdf" || buffer.subarray(0, 5).toString() !== "%PDF-") {
      return messageReply("Upload a valid PDF.", 400);
    }
  } else {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return messageReply("Upload a JPEG, PNG, or WebP image.", 400);
    }
    try {
      const image = sharp(buffer, { limitInputPixels: 16_000_000 });
      const metadata = await image.metadata();
      if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format)) {
        return messageReply("Upload a valid JPEG, PNG, or WebP image.", 400);
      }
      buffer = await image.rotate().resize(512, 512, { fit: "cover", withoutEnlargement: true }).webp().toBuffer();
    } catch {
      return messageReply("The image could not be processed.", 400);
    }
  }

  const db = portfolioDatabase();
  if (!db) return messageReply("Uploads are temporarily unavailable.", 503);
  const path = `${slot}/${crypto.randomUUID()}.${isDocument ? "pdf" : "webp"}`;
  const fileName = sanitizeFileName(file.name, `${slot}.${isDocument ? "pdf" : "webp"}`);
  const updatedAt = new Date().toISOString();
  const storage = db.storage.from(ASSET_BUCKET);
  const previous = await db.from("portfolio_assets").select("object_path").eq("slot", slot).maybeSingle();
  if (previous.error) return messageReply("The current file could not be checked.", 503);
  const upload = await storage.upload(path, buffer, { contentType: isDocument ? "application/pdf" : "image/webp" });
  if (upload.error) return messageReply("The file could not be uploaded.", 503);

  const saveRow = (includeFileName: boolean) =>
    previous.data
      ? db
          .from("portfolio_assets")
          .update(includeFileName ? { object_path: path, file_name: fileName, updated_at: updatedAt } : { object_path: path, updated_at: updatedAt })
          .eq("slot", slot)
          .eq("object_path", previous.data.object_path)
          .select("slot")
          .maybeSingle()
      : db
          .from("portfolio_assets")
          .insert(includeFileName ? { slot, object_path: path, file_name: fileName, updated_at: updatedAt } : { slot, object_path: path, updated_at: updatedAt })
          .select("slot")
          .single();

  let changed = await saveRow(true);
  if (changed.error && /file_name/i.test(changed.error.message ?? "")) {
    changed = await saveRow(false);
  }
  if (changed.error || !changed.data) {
    await storage.remove([path]);
    return messageReply("The file could not be published. Please retry.", 409);
  }
  if (previous.data) await storage.remove([previous.data.object_path]);
  revalidateTag(PORTFOLIO_TAG, { expire: 0 });
  return reply({ message: "File published.", fileName, updatedAt }, 200);
}
