/** Attachment rules shared by the browser and the server. */

export type AttachmentOwner = "meeting" | "followup" | "feedback";

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_SAVE = 5;

/** Cloudinary resource type per extension: documents as raw files, images as images, audio as "video". */
export const ATTACHMENT_TYPES: Record<string, "raw" | "image" | "video"> = {
  pdf: "raw",
  doc: "raw",
  docx: "raw",
  xls: "raw",
  xlsx: "raw",
  png: "image",
  jpg: "image",
  jpeg: "image",
  mp3: "video",
  m4a: "video",
  wav: "video",
  webm: "video",
  ogg: "video",
};

export const ATTACHMENT_ACCEPT = Object.keys(ATTACHMENT_TYPES).map((e) => `.${e}`).join(",");

export function extensionOf(name: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(name.trim());
  return m ? m[1].toLowerCase() : "";
}

/** A file uploaded to Cloudinary but not yet linked to a record. */
export interface PendingAttachment {
  publicId: string;
  resourceType: "raw" | "image" | "video";
  originalName: string;
  bytes: number;
}

/** An attachment as shown in the UI (opened through /api/attachments/[id]). */
export interface AttachmentView {
  id: string;
  name: string;
  bytes: number;
  kind: "document" | "image" | "audio";
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
