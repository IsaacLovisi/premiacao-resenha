import { Redis } from "@upstash/redis";

// Minimal key/value interface. Values are always JSON objects/arrays so that
// Upstash's automatic JSON (de)serialization never turns a string into a number.
export interface Store {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  del(...keys: string[]): Promise<void>;
  hget<T>(key: string, field: string): Promise<T | null>;
  hgetall<T>(key: string): Promise<Record<string, T>>;
  hset(key: string, field: string, value: unknown): Promise<void>;
  hdel(key: string, field: string): Promise<void>;
}

function redisStore(url: string, token: string): Store {
  const r = new Redis({ url, token });
  return {
    get: <T>(k: string) => r.get<T>(k),
    async set(k, v) {
      await r.set(k, v);
    },
    async del(...ks) {
      if (ks.length) await r.del(...ks);
    },
    hget: <T>(k: string, f: string) => r.hget<T>(k, f),
    async hgetall<T>(k: string) {
      return ((await r.hgetall(k)) ?? {}) as Record<string, T>;
    },
    async hset(k, f, v) {
      await r.hset(k, { [f]: v });
    },
    async hdel(k, f) {
      await r.hdel(k, f);
    },
  };
}

// In-memory fallback for local development only (survives hot reloads).
function memoryStore(): Store {
  const g = globalThis as unknown as { __awardsMem?: Map<string, unknown> };
  const m = (g.__awardsMem ??= new Map<string, unknown>());
  const clone = <T>(v: unknown): T => JSON.parse(JSON.stringify(v));
  const hash = (k: string) => (m.get(k) as Record<string, unknown> | undefined) ?? {};
  return {
    async get<T>(k: string) {
      return m.has(k) ? clone<T>(m.get(k)) : null;
    },
    async set(k, v) {
      m.set(k, clone(v));
    },
    async del(...ks) {
      ks.forEach((k) => m.delete(k));
    },
    async hget<T>(k: string, f: string) {
      const v = hash(k)[f];
      return v === undefined ? null : clone<T>(v);
    },
    async hgetall<T>(k: string) {
      return clone<Record<string, T>>(hash(k));
    },
    async hset(k, f, v) {
      m.set(k, { ...hash(k), [f]: clone(v) });
    },
    async hdel(k, f) {
      const h = hash(k);
      delete h[f];
      m.set(k, h);
    },
  };
}

let store: Store | undefined;

export function db(): Store {
  if (store) return store;
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    store = redisStore(url, token);
  } else if (process.env.NODE_ENV !== "production" || process.env.ALLOW_MEMORY_STORE) {
    console.warn("[awards] Sem Redis configurado — usando armazenamento em memória.");
    store = memoryStore();
  } else {
    throw new Error(
      "Banco não configurado: conecte um Upstash Redis no Vercel (Storage) para definir KV_REST_API_URL e KV_REST_API_TOKEN.",
    );
  }
  return store;
}
