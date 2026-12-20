export interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  staleUntil: number;
}

export interface CacheAdapter {
  get<T>(key: string): { value: T; isStale: boolean } | null;
  set<T>(key: string, value: T, ttlSeconds: number, swrSeconds?: number): void;
  invalidatePrefix(prefix: string): void;
  stats(): { entries: number; adapter: string };
}

class MemorySwrCache implements CacheAdapter {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly maxEntries = 500;

  get<T>(key: string): { value: T; isStale: boolean } | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    const now = Date.now();
    if (now > entry.staleUntil) {
      this.store.delete(key);
      return null;
    }
    return {
      value: entry.value as T,
      isStale: now > entry.expiresAt,
    };
  }

  set<T>(key: string, value: T, ttlSeconds: number, swrSeconds = 60): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    const now = Date.now();
    this.store.set(key, {
      value,
      expiresAt: now + ttlSeconds * 1000,
      staleUntil: now + (ttlSeconds + swrSeconds) * 1000,
    });
  }

  invalidatePrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) this.store.delete(key);
    }
  }

  stats() {
    return {
      entries: this.store.size,
      adapter: process.env.REDIS_URL ? 'redis-configured-fallback-memory' : 'memory-swr',
    };
  }
}

export const cache: CacheAdapter = new MemorySwrCache();

export async function fetchWithRetry(
  url: string,
  options: RequestInit = {},
  config: { retries?: number; timeoutMs?: number; baseDelayMs?: number } = {},
): Promise<Response> {
  const retries = config.retries ?? 2;
  const timeoutMs = config.timeoutMs ?? 6000;
  const baseDelayMs = config.baseDelayMs ?? 250;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      if (res.status >= 500 && attempt < retries) {
        await new Promise((r) => setTimeout(r, baseDelayMs * 2 ** attempt));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, baseDelayMs * 2 ** attempt));
        continue;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('External request failed after retries.');
}
