import { del, list } from "@vercel/blob";

// Two ways Vercel connects a Blob store: a classic read-write token, or (newer stores) a store id
// with short-lived OIDC credentials that Vercel injects at runtime.
export type BlobMode = "token" | "oidc" | null;
export const blobMode = (): BlobMode =>
  process.env.BLOB_READ_WRITE_TOKEN ? "token" : process.env.BLOB_STORE_ID ? "oidc" : null;
export const blobEnabled = () => blobMode() !== null;

async function allBlobs() {
  const out: { url: string; size: number }[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ cursor, limit: 1000 });
    out.push(...page.blobs.map((b) => ({ url: b.url, size: b.size })));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out;
}

/** Bytes and file count currently stored in Vercel Blob (null when Blob isn't configured). */
export async function blobUsage() {
  if (!blobEnabled()) return null;
  const blobs = await allBlobs();
  return { bytes: blobs.reduce((n, b) => n + b.size, 0), count: blobs.length };
}

/** Deletes every stored file that no nomination, finalist or saved result points to. */
export async function deleteUnusedMedia(used: Set<string>) {
  if (!blobEnabled()) return { removed: 0, freed: 0 };
  const unused = (await allBlobs()).filter((b) => !used.has(b.url));
  for (let k = 0; k < unused.length; k += 100) await del(unused.slice(k, k + 100).map((b) => b.url));
  return { removed: unused.length, freed: unused.reduce((n, b) => n + b.size, 0) };
}
