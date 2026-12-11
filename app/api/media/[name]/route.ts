import { readFile } from "fs/promises";
import path from "path";

const TYPES: Record<string, string> = {
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  mp4: "video/mp4",
  webm: "video/webm",
  quicktime: "video/quicktime",
};

// Dev-only: serves files saved by /api/upload-local, with Range support so videos can seek.
export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  if (process.env.NODE_ENV === "production") return new Response("Not found", { status: 404 });
  const name = path.basename((await params).name);
  let buf: Buffer;
  try {
    buf = await readFile(path.join(process.cwd(), ".uploads", name));
  } catch {
    return new Response("Not found", { status: 404 });
  }
  const type = TYPES[name.split(".").pop() ?? ""] ?? "application/octet-stream";
  const range = req.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const start = Number(range[1] || 0);
    const end = range[2] ? Math.min(Number(range[2]), buf.length - 1) : buf.length - 1;
    return new Response(new Uint8Array(buf.subarray(start, end + 1)), {
      status: 206,
      headers: {
        "content-type": type,
        "content-range": `bytes ${start}-${end}/${buf.length}`,
        "accept-ranges": "bytes",
      },
    });
  }
  return new Response(new Uint8Array(buf), { headers: { "content-type": type, "accept-ranges": "bytes" } });
}
