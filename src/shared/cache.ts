interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  storedAt: number;
}

export class TtlCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private readonly maxEntries: number;

  constructor(maxEntries = 500) {
    this.maxEntries = maxEntries;
  }

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlSeconds: number): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    const now = Date.now();
    this.store.set(key, {
      value,
      storedAt: now,
      expiresAt: now + ttlSeconds * 1000,
    });
  }

  async getOrSet<T>(
    key: string,
    ttlSeconds: number,
    fetcher: () => Promise<T>
  ): Promise<{ value: T; cacheHit: boolean }> {
    const cached = this.get<T>(key);
    if (cached !== null) {
      return { value: cached, cacheHit: true };
    }

    const existingPromise = this.inflight.get(key) as Promise<T> | undefined;
    if (existingPromise) {
      const value = await existingPromise;
      return { value, cacheHit: true };
    }

    const promise = fetcher()
      .then((result) => {
        this.set(key, result, ttlSeconds);
        return result;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, promise);
    const value = await promise;
    return { value, cacheHit: false };
  }

  clear(): void {
    this.store.clear();
    this.inflight.clear();
  }
}

const globalForCache = globalThis as unknown as {
  verityCache?: TtlCache;
};

export const appCache = globalForCache.verityCache ?? new TtlCache(800);
if (process.env.NODE_ENV !== "production") {
  globalForCache.verityCache = appCache;
}
