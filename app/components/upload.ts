import { upload, uploadPresigned } from "@vercel/blob/client";
import { MAX_VIDEO_MB, MAX_VIDEO_SECONDS } from "@/lib/constants";
import type { Media } from "@/lib/data";
import { compressPhoto, compressVideo } from "./compress";

// Biggest original we'll even try to compress (a phone's 4K minute is ~400 MB).
const MAX_ORIGINAL_VIDEO_MB = 800;

function videoSeconds(file: File): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(v.src);
      resolve(Number.isFinite(v.duration) ? v.duration : 0);
    };
    v.onerror = () => resolve(0); // unknown format: the size limit still applies after compression
    v.src = URL.createObjectURL(file);
  });
}

/**
 * Compresses (always) and uploads one photo or video. Progress: videos spend 0–70% compressing and
 * 70–100% uploading; photos compress instantly.
 */
export type UploadStage = "compressing" | "sending";

export async function uploadMedia(
  file: File,
  blobMode: "token" | "oidc" | null,
  onProgress?: (pct: number, stage: UploadStage) => void,
): Promise<Media> {
  const kind = file.type.startsWith("video/") ? "video" : "image";
  let body: Blob;
  let share = 0; // how much of the bar compression took

  if (kind === "video") {
    if (file.size > MAX_ORIGINAL_VIDEO_MB * 1024 * 1024)
      throw new Error("Vídeo grande demais pra processar. Corta um trecho menor.");
    if ((await videoSeconds(file)) > MAX_VIDEO_SECONDS)
      throw new Error(`Vídeo muito longo (máx. ${MAX_VIDEO_SECONDS} segundos). Corta um trecho menor.`);
    share = 70;
    const fitsAsIs = file.size <= MAX_VIDEO_MB * 1024 * 1024;
    body = (await compressVideo(file, (p) => onProgress?.(p * 0.7, "compressing"), fitsAsIs)) ?? file;
    if (body.size > MAX_VIDEO_MB * 1024 * 1024)
      throw new Error(
        body === file
          ? `Esse aparelho não conseguiu comprimir o vídeo e ele passa de ${MAX_VIDEO_MB} MB. Corta um trecho menor.`
          : `Mesmo comprimido o vídeo passou de ${MAX_VIDEO_MB} MB. Corta um trecho menor.`,
      );
  } else {
    body = await compressPhoto(file);
  }
  const ext = body.type === "video/mp4" ? "mp4" : body.type === "image/jpeg" ? "jpg" : (file.name.split(".").pop() ?? "bin");
  const progress = (pct: number) => onProgress?.(share + (pct * (100 - share)) / 100, "sending");
  progress(0);

  if (blobMode) {
    const send = blobMode === "oidc" ? uploadPresigned : upload;
    const blob = await send(`midia/${crypto.randomUUID()}.${ext}`, body, {
      access: "public",
      handleUploadUrl: "/api/upload",
      contentType: body.type || file.type,
      onUploadProgress: (e) => progress(e.percentage),
      // Big files go up in parallel parts: faster, and a dropped chunk is retried instead of restarting.
      multipart: body.size > 8 * 1024 * 1024,
    });
    return { url: blob.url, kind };
  }
  const res = await fetch("/api/upload-local", {
    method: "POST",
    headers: { "content-type": body.type || file.type },
    body,
  });
  if (!res.ok) throw new Error("Falha no upload");
  progress(100);
  return { url: (await res.json()).url, kind };
}
