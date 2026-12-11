import { getPhoto } from "@/lib/data";

// Serves a participant photo stored as a data URL. Callers add ?v=<version> to bust the cache.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const data = await getPhoto((await params).id);
  const m = data?.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), {
    headers: { "content-type": m[1], "cache-control": "public, max-age=31536000, immutable" },
  });
}
