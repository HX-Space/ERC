"use client";

import { useState } from "react";
import { FileText, ImageIcon, Mic, Paperclip, X } from "lucide-react";
import { discardUploadAction, getUploadSignatureAction } from "@/app/actions/attachments";
import { useT } from "@/components/i18n/lang";
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_SAVE,
  extensionOf,
  formatBytes,
  type AttachmentOwner,
  type AttachmentView,
  type PendingAttachment,
} from "@/lib/attachments";

/** Uploads one file straight to Cloudinary with a server signature. Throws a readable message. */
export async function uploadAttachment(
  owner: AttachmentOwner,
  file: Blob,
  name: string,
  onProgress?: (pct: number) => void,
): Promise<PendingAttachment> {
  const ext = extensionOf(name);
  const resourceType = ATTACHMENT_TYPES[ext];
  if (!resourceType) throw new Error("type");
  if (file.size > MAX_ATTACHMENT_BYTES) throw new Error("size");
  const sig = await getUploadSignatureAction(owner);
  if (!sig.ok) throw new Error(sig.error);

  const body = new FormData();
  body.append("file", file, name);
  body.append("api_key", sig.apiKey);
  body.append("timestamp", String(sig.timestamp));
  body.append("signature", sig.signature);
  body.append("folder", sig.folder);
  body.append("type", sig.type);

  const res = await new Promise<{ public_id: string; bytes: number }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${sig.cloudName}/${resourceType}/upload`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && json.public_id) resolve(json);
        else reject(new Error(json?.error?.message || "upload"));
      } catch {
        reject(new Error("upload"));
      }
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(body);
  });
  return { publicId: res.public_id, resourceType, originalName: name, bytes: res.bytes };
}

/** File picker for a form: uploads as soon as files are chosen; the parent saves the list with the record. */
export function AttachmentPicker({
  owner,
  value,
  onChange,
  max = MAX_ATTACHMENTS_PER_SAVE,
  label,
}: {
  owner: AttachmentOwner;
  value: PendingAttachment[];
  onChange: (next: PendingAttachment[]) => void;
  max?: number;
  label?: string;
}) {
  const t = useT();
  const [busy, setBusy] = useState<{ name: string; pct: number } | null>(null);
  const [error, setError] = useState("");

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    let list = value;
    for (const file of Array.from(files)) {
      if (list.length >= max) {
        setError(t(`Up to ${max} files.`, `${max} ملفات كحد أقصى.`));
        break;
      }
      setBusy({ name: file.name, pct: 0 });
      try {
        const up = await uploadAttachment(owner, file, file.name, (pct) => setBusy({ name: file.name, pct }));
        list = [...list, up];
        onChange(list);
      } catch (e) {
        const m = e instanceof Error ? e.message : "";
        setError(
          m === "type"
            ? t(`${file.name}: this file type is not allowed.`, `${file.name}: نوع الملف غير مسموح.`)
            : m === "size"
              ? t(`${file.name} is larger than 25 MB.`, `${file.name} أكبر من 25 ميجابايت.`)
              : m === "network" || m === "upload"
                ? t(`${file.name} could not be uploaded. Try again.`, `تعذر رفع ${file.name}. حاول مرة أخرى.`)
                : m,
        );
      }
    }
    setBusy(null);
  }

  function remove(p: PendingAttachment) {
    onChange(value.filter((x) => x.publicId !== p.publicId));
    void discardUploadAction(p.publicId, p.resourceType);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <label
          className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-[6px] border border-line-2 bg-surface px-3 text-[13px] font-medium text-ink hover:bg-surface-2 ${
            busy || value.length >= max ? "pointer-events-none opacity-50" : ""
          }`}
        >
          <Paperclip className="size-4" strokeWidth={1.75} aria-hidden />
          {label ?? t("Attach files", "إرفاق ملفات")}
          <input
            type="file"
            multiple
            accept={ATTACHMENT_ACCEPT}
            className="sr-only"
            aria-label={label ?? t("Attach files", "إرفاق ملفات")}
            disabled={Boolean(busy) || value.length >= max}
            onChange={(e) => {
              void pick(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        <span className="text-[12px] text-muted">
          {t(
            "PDF, Word, Excel, images or audio · up to 25 MB each",
            "PDF أو Word أو Excel أو صور أو صوت · حتى 25 ميجابايت لكل ملف",
          )}
        </span>
      </div>
      {busy ? (
        <p className="text-[12px] text-muted" role="status">
          {t(`Uploading ${busy.name}… ${busy.pct}%`, `جارٍ رفع ${busy.name}… ${busy.pct}%`)}
        </p>
      ) : null}
      {error ? (
        <p className="text-[12px] text-risk" role="alert">
          {error}
        </p>
      ) : null}
      {value.length ? (
        <ul className="flex flex-wrap gap-2">
          {value.map((p) => (
            <li
              key={p.publicId}
              className="inline-flex max-w-full items-center gap-2 rounded-[6px] border border-line bg-surface-2 px-2.5 py-1 text-[13px]"
            >
              <KindIcon kind={p.resourceType === "image" ? "image" : p.resourceType === "video" ? "audio" : "document"} />
              <span className="truncate" dir="auto">
                {p.originalName}
              </span>
              <span className="num text-[12px] text-muted">{formatBytes(p.bytes)}</span>
              <button
                type="button"
                aria-label={t(`Remove ${p.originalName}`, `إزالة ${p.originalName}`)}
                className="grid size-5 cursor-pointer place-items-center rounded text-muted hover:bg-surface hover:text-ink"
                onClick={() => remove(p)}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Saved attachments: each opens through the access-checked /api/attachments/[id] route. */
export function AttachmentList({ items, className }: { items?: AttachmentView[]; className?: string }) {
  const t = useT();
  if (!items?.length) return null;
  return (
    <ul className={`flex flex-wrap gap-2 ${className ?? ""}`} aria-label={t("Attachments", "المرفقات")}>
      {items.map((a) => (
        <li key={a.id}>
          <a
            href={`/api/attachments/${a.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-2 rounded-[6px] border border-line bg-surface-2 px-2.5 py-1 text-[13px] text-ink hover:border-line-2 hover:text-accent"
          >
            <KindIcon kind={a.kind} />
            <span className="truncate" dir="auto">
              {a.name}
            </span>
            <span className="num text-[12px] text-muted">{formatBytes(a.bytes)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function KindIcon({ kind }: { kind: AttachmentView["kind"] }) {
  const Icon = kind === "image" ? ImageIcon : kind === "audio" ? Mic : FileText;
  return <Icon className="size-3.5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />;
}
