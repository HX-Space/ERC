import { v2 as cloudinary } from "cloudinary";
import { query } from "@/lib/db";
import {
  ATTACHMENT_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_SAVE,
  extensionOf,
  type AttachmentOwner,
  type AttachmentView,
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

let tableReady: boolean | null = null;

/** Attachments work when Cloudinary is configured and the 002_attachments.sql table exists. */
export async function attachmentsEnabled(): Promise<boolean> {
  if (!config()) return false;
  if (tableReady) return true;
  try {
    const { rows } = await query<{ ok: boolean }>(
      `SELECT to_regclass('employee_relations_attachments') IS NOT NULL AS ok`,
    );
    tableReady = rows[0]?.ok ?? false;
  } catch {
    tableReady = false;
  }
  return tableReady;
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

/* ---------- Linking uploads to a record ---------- */

/** Checks each upload against Cloudinary itself (real size and type), then links it. */
export async function linkAttachments(
  owner: AttachmentOwner,
  ownerId: string,
  pending: PendingAttachment[] | undefined,
  userId: string,
): Promise<{ linked: number; rejected: string[] }> {
  const rejected: string[] = [];
  if (!pending?.length) return { linked: 0, rejected };
  if (!(await attachmentsEnabled())) return { linked: 0, rejected: pending.map((p) => p.originalName) };

  let linked = 0;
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
      await query(
        `INSERT INTO employee_relations_attachments
           (owner_type, owner_id, public_id, resource_type, format, bytes, original_name, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (public_id) DO NOTHING`,
        [owner, ownerId, p.publicId, p.resourceType, ext, res.bytes, name, userId],
      );
      linked++;
    } catch {
      rejected.push(name);
    }
  }
  return { linked, rejected };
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
  const { rowCount } = await query(`SELECT 1 FROM employee_relations_attachments WHERE public_id = $1`, [publicId]);
  if (rowCount) return; // linked to a record: never delete from here
  await destroy(publicId, resourceType);
}

/* ---------- Reading ---------- */

type Row = {
  id: string;
  owner_id: string;
  resource_type: string;
  format: string;
  bytes: number;
  original_name: string;
};

function toView(r: Row): AttachmentView {
  return {
    id: r.id,
    name: r.original_name,
    bytes: r.bytes,
    kind: r.resource_type === "image" ? "image" : r.resource_type === "video" ? "audio" : "document",
  };
}

/** Attachments for many records at once, keyed by owner id. Empty when attachments are off. */
export async function attachmentsFor(
  owner: AttachmentOwner,
  ownerIds: string[],
): Promise<Record<string, AttachmentView[]>> {
  const out: Record<string, AttachmentView[]> = {};
  if (!ownerIds.length || !(await attachmentsEnabled())) return out;
  const { rows } = await query<Row>(
    `SELECT id, owner_id, resource_type, format, bytes, original_name
       FROM employee_relations_attachments
      WHERE owner_type = $1 AND owner_id = ANY($2::text[])
      ORDER BY created_at`,
    [owner, ownerIds],
  );
  for (const r of rows) (out[r.owner_id] ??= []).push(toView(r));
  return out;
}

export async function getAttachment(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(await attachmentsEnabled())) return null;
  const { rows } = await query<Row & { owner_type: AttachmentOwner; public_id: string }>(
    `SELECT id, owner_type, owner_id, public_id, resource_type, format, bytes, original_name
       FROM employee_relations_attachments WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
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

/** Adds each record's attachments (by its id). Records stay unchanged when attachments are off. */
export async function withAttachments<R extends { id: string }>(owner: AttachmentOwner, records: R[]): Promise<R[]> {
  const map = await attachmentsFor(owner, records.map((r) => r.id));
  return records.map((r) => (map[r.id] ? { ...r, attachments: map[r.id] } : r));
}
