import { getCustomSound } from "@/lib/data";

// Serves an organizer-uploaded ceremony sound (stored as a data URL). Callers add ?v= to bust caches.
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const data = await getCustomSound((await params).name);
  const m = data?.match(/^data:(audio\/[\w.+-]+);base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), {
    headers: { "content-type": m[1], "cache-control": "public, max-age=31536000, immutable" },
  });
}
