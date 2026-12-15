import { v2 as cloudinary } from "cloudinary";
import { HrxError } from "@/lib/hrx-server";
import { ercCall, type HrxFile } from "@/lib/hrx-erc";
import {
  ATTACHMENT_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_SAVE,
  extensionOf,
  type AttachmentOwner,
  type PendingAttachment,
} from "@/lib/attachments";
import { can, canAccessView, type Actor } from "@/lib/rbac";

/** Every upload lives in this Cloudinary folder, stored as "private" (no public URL). */
export const UPLOAD_FOLDER = "erc";
const DELIVERY_TYPE = "private";

function config() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return null;
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
  return { cloudName, apiKey, apiSecret };
}

/** Attachments work when Cloudinary is configured. Which record a file belongs to is kept in HRX. */
export async function attachmentsEnabled(): Promise<boolean> {
  return config() !== null;
}

/* ---------- Who may add / open attachments ---------- */

export function canUpload(actor: Actor, owner: AttachmentOwner): boolean {
  if (owner === "meeting") return can(actor, "erc.meetings.create");
  if (owner === "followup") return can(actor, "erc.followups.close");
  return canAccessView(actor, "feedback");
}

/* ---------- Upload signature (the browser uploads straight to Cloudinary) ---------- */

export function signUpload() {
  const cfg = config();
  if (!cfg) return null;
  const timestamp = Math.round(Date.now() / 1000);
  const params = { folder: UPLOAD_FOLDER, timestamp, type: DELIVERY_TYPE };
  const signature = cloudinary.utils.api_sign_request(params, cfg.apiSecret);
  return { cloudName: cfg.cloudName, apiKey: cfg.apiKey, signature, ...params };
}

/* ---------- Checking uploads before a save ---------- */

/**
 * Checks each upload against Cloudinary itself (real size and type) and returns the file
 * details HRX stores with the meeting, follow-up or feedback. Rejected uploads are deleted.
 */
export async function checkUploads(
  pending: PendingAttachment[] | undefined,
): Promise<{ files: HrxFile[]; rejected: string[] }> {
  const files: HrxFile[] = [];
  const rejected: string[] = [];
  if (!pending?.length) return { files, rejected };
  if (!(await attachmentsEnabled())) return { files, rejected: pending.map((p) => p.originalName) };

  for (const p of pending.slice(0, MAX_ATTACHMENTS_PER_SAVE)) {
    const name = String(p.originalName ?? "file").slice(0, 200);
    try {
      if (!String(p.publicId).startsWith(`${UPLOAD_FOLDER}/`)) throw new Error("outside folder");
      const res = await cloudinary.api.resource(p.publicId, { resource_type: p.resourceType, type: DELIVERY_TYPE });
      const ext = (res.format as string | undefined)?.toLowerCase() || extensionOf(res.public_id as string) || extensionOf(name);
      if (!ATTACHMENT_TYPES[ext] || res.bytes > MAX_ATTACHMENT_BYTES) {
        await destroy(p.publicId, p.resourceType);
        throw new Error("type or size");
      }
      files.push({ public_id: p.publicId, resource_type: p.resourceType, format: ext, bytes: res.bytes, original_name: name });
    } catch {
      rejected.push(name);
    }
  }
  return { files, rejected };
}

async function destroy(publicId: string, resourceType: string) {
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType, type: DELIVERY_TYPE, invalidate: true });
  } catch {
    /* best effort */
  }
}

/** Removes an upload that was never linked to a record (removed from a form before saving). */
export async function discardUpload(publicId: string, resourceType: string): Promise<void> {
  if (!config() || !publicId.startsWith(`${UPLOAD_FOLDER}/`)) return;
  try {
    const q = new URLSearchParams({ public_id: publicId });
    const data = await ercCall("GET", `/api/v1/erc/attachments?${q}`);
    if (data.linked !== false) return; // linked to a record (or unclear): never delete from here
  } catch {
    return; // HRX could not confirm it is unused: keep the file
  }
  await destroy(publicId, resourceType);
}

/* ---------- Reading ---------- */

/** GET /api/v1/erc/attachments/{id}: HRX returns it only if this person may open its record. */
export async function getAttachment(
  id: string,
): Promise<{ public_id: string; resource_type: string; format: string } | "forbidden" | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(await attachmentsEnabled())) return null;
  try {
    const a = await ercCall("GET", `/api/v1/erc/attachments/${id}`);
    return { public_id: String(a.public_id ?? ""), resource_type: String(a.resource_type ?? ""), format: String(a.format ?? "") };
  } catch (error) {
    if (error instanceof HrxError && (error.kind === "forbidden" || error.kind === "auth")) return "forbidden";
    return null;
  }
}

/** A signed Cloudinary link that stops working after `seconds`. */
export function signedDownloadUrl(
  a: { public_id: string; resource_type: string; format: string },
  seconds = 300,
): string | null {
  if (!config()) return null;
  return cloudinary.utils.private_download_url(a.public_id, a.resource_type === "raw" ? "" : a.format, {
    resource_type: a.resource_type,
    type: DELIVERY_TYPE,
    expires_at: Math.round(Date.now() / 1000) + seconds,
  });
}
