// Everything people attach is shrunk in the browser before upload: good enough for a TV, far from 4K.

const PHOTO_MAX_SIDE = 1920;
const PHOTO_QUALITY = 0.82;
const VIDEO_MAX_SIDE = 1280; // 720p, landscape or portrait
const VIDEO_BITRATE = 2_200_000; // ≈ 17 MB per minute
const AUDIO_BITRATE = 128_000;
const VIDEO_FPS = 30;
// Already this light? Then it goes up untouched (no time wasted re-encoding).
const PHOTO_OK_BYTES = 900 * 1024;
const VIDEO_OK_BITRATE = 3_500_000;

/** Decodes a photo (createImageBitmap, or an <img> for formats only the browser's image loader knows). */
async function decode(file: File): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await createImageBitmap(file);
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}

export async function compressPhoto(file: File): Promise<Blob> {
  // Animated GIFs would lose their animation on a canvas; small ones go as they are.
  if (file.type === "image/gif") {
    if (file.size <= 5 * 1024 * 1024) return file;
    throw new Error("GIF grande demais (máx. 5 MB).");
  }
  let img;
  try {
    img = await decode(file);
  } catch {
    throw new Error("Não consegui abrir essa foto. Tenta outra, ou manda um print dela.");
  }
  if (file.type === "image/jpeg" && file.size <= PHOTO_OK_BYTES && Math.max(img.width, img.height) <= PHOTO_MAX_SIDE)
    return file;
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", PHOTO_QUALITY));
  if (!out) throw new Error("Não consegui preparar essa foto. Tenta outra.");
  return out;
}

/**
 * Re-encodes a video to 720p H.264/AAC MP4 with the device's own encoder (WebCodecs, via Mediabunny).
 * Returns null when this browser can't do it (or would have to drop the sound), so the caller can decide.
 */
export async function compressVideo(file: File, onProgress?: (pct: number) => void): Promise<Blob | null> {
  if (typeof VideoEncoder === "undefined") return null;
  const mb = await import("mediabunny");
  if (!(await mb.canEncodeVideo("avc"))) return null;
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return null;
    const w = track.displayWidth;
    const h = track.displayHeight;
    const seconds = await input.computeDuration();
    if (file.type === "video/mp4" && Math.max(w, h) <= VIDEO_MAX_SIDE && seconds > 0 && (file.size * 8) / seconds <= VIDEO_OK_BITRATE)
      return file;
    const scale = Math.min(1, VIDEO_MAX_SIDE / Math.max(w, h));
    const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
    const conversion = await mb.Conversion.init({
      input,
      output,
      tracks: "primary",
      video: { width: even(w * scale), height: even(h * scale), fit: "contain", codec: "avc", bitrate: VIDEO_BITRATE, frameRate: VIDEO_FPS },
      // Phone videos already carry AAC: it's copied as is. Only odd codecs get re-encoded.
      audio: async (track) => (track.codec === "aac" ? {} : { codec: "aac", bitrate: AUDIO_BITRATE }),
    });
    // Never trade the sound for a smaller file.
    if (!conversion.isValid || conversion.discardedTracks.some((d) => d.track.type === "audio")) return null;
    conversion.onProgress = (p) => onProgress?.(p * 100);
    await conversion.execute();
    const buffer = output.target.buffer;
    if (!buffer) return null;
    const out = new Blob([buffer], { type: "video/mp4" });
    return out.size < file.size ? out : file;
  } catch {
    return null;
  } finally {
    input.dispose?.();
  }
}
