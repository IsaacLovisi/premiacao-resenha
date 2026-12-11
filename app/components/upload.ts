import { upload, uploadPresigned } from "@vercel/blob/client";
import { MAX_VIDEO_MB, MAX_VIDEO_SECONDS } from "@/lib/constants";
import type { Media } from "@/lib/data";

const MAX_IMAGE_SIDE = 1600;

// Shrinks photos before upload so a phone picture doesn't cost 8MB.
async function shrinkImage(file: File): Promise<Blob> {
  if (file.type === "image/gif") return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.85));
}

function videoSeconds(file: File): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(v.src);
      resolve(Number.isFinite(v.duration) ? v.duration : 0);
    };
    v.onerror = () => resolve(0); // unknown format: let the size limit decide
    v.src = URL.createObjectURL(file);
  });
}

export async function uploadMedia(
  file: File,
  blobMode: "token" | "oidc" | null,
  onProgress?: (pct: number) => void,
): Promise<Media> {
  const kind = file.type.startsWith("video/") ? "video" : "image";
  if (kind === "video" && file.size > MAX_VIDEO_MB * 1024 * 1024)
    throw new Error(`Vídeo muito grande (máx. ${MAX_VIDEO_MB} MB). Corta um trecho menor.`);
  if (kind === "video" && (await videoSeconds(file)) > MAX_VIDEO_SECONDS)
    throw new Error(`Vídeo muito longo (máx. ${MAX_VIDEO_SECONDS} segundos). Corta um trecho menor.`);
  // Formats the browser can't decode (e.g. some HEIC/SVG) are uploaded as they are.
  const body = kind === "image" ? await shrinkImage(file).catch(() => file) : file;
  const ext = kind === "image" && body !== file ? "jpg" : (file.name.split(".").pop() ?? "bin");

  if (blobMode) {
    const send = blobMode === "oidc" ? uploadPresigned : upload;
    const blob = await send(`midia/${crypto.randomUUID()}.${ext}`, body, {
      access: "public",
      handleUploadUrl: "/api/upload",
      contentType: body.type || file.type,
      onUploadProgress: (e) => onProgress?.(e.percentage),
    });
    return { url: blob.url, kind };
  }
  const res = await fetch("/api/upload-local", {
    method: "POST",
    headers: { "content-type": body.type || file.type },
    body,
  });
  if (!res.ok) throw new Error("Falha no upload");
  onProgress?.(100);
  return { url: (await res.json()).url, kind };
}
