import { del, list } from "@vercel/blob";
import { db } from "./store";

// Story photos/videos live under this prefix; nothing outside it is ever deleted by the app.
const MEDIA_PREFIX = "midia/";

// Two ways Vercel connects a Blob store: a classic read-write token, or (newer stores) a store id
// with short-lived OIDC credentials that Vercel injects at runtime.
export type BlobMode = "token" | "oidc" | null;
export const blobMode = (): BlobMode =>
  process.env.BLOB_READ_WRITE_TOKEN ? "token" : process.env.BLOB_STORE_ID ? "oidc" : null;
export const blobEnabled = () => blobMode() !== null;

async function allBlobs(prefix?: string) {
  const out: { url: string; size: number }[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ cursor, limit: 1000, prefix });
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

// Listing the store is slow and the free plan allows ~2,000 listings a month, so uploads read a
// copy of the total that is refreshed at most every 2 minutes.
const USAGE_KEY = "blobUsage";
const USAGE_TTL = 2 * 60 * 1000;

export async function cachedBlobUsage() {
  if (!blobEnabled()) return null;
  const hit = await db().get<{ bytes: number; count: number; at: number }>(USAGE_KEY);
  if (hit && Date.now() - hit.at < USAGE_TTL) return hit;
  const fresh = await blobUsage();
  if (fresh) await db().set(USAGE_KEY, { ...fresh, at: Date.now() });
  return fresh;
}

/** Deletes story media (only under midia/) that no nomination, finalist or saved result points to. */
export async function deleteUnusedMedia(used: Set<string>) {
  if (!blobEnabled()) return { removed: 0, freed: 0 };
  const unused = (await allBlobs(MEDIA_PREFIX)).filter((b) => !used.has(b.url));
  await db().del(USAGE_KEY);
  for (let k = 0; k < unused.length; k += 100) await del(unused.slice(k, k + 100).map((b) => b.url));
  return { removed: unused.length, freed: unused.reduce((n, b) => n + b.size, 0) };
}
