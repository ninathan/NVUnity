type RateLimitEntry = {
    count: number;
    resetAt: number;
};

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 60;
const store = new Map<string, RateLimitEntry>();

export function checkRateLimit(key: string) {
    const now = Date.now();
    const entry = store.get(key);

    if (!entry || entry.resetAt <= now) {
        store.set(key, {
            count: 1,
            resetAt: now + WINDOW_MS,
        });

        return {
            allowed: true,
            remaining: MAX_REQUESTS - 1,
            resetAt: now + WINDOW_MS,
        };
    }

    if (entry.count >= MAX_REQUESTS) {
        return {
            allowed: false,
            remaining: 0,
            resetAt: entry.resetAt,
        };
    }

    entry.count += 1;

    return {
        allowed: true,
        remaining: MAX_REQUESTS - entry.count,
        resetAt: entry.resetAt,
    };
}

export function pruneExpiredRateLimitEntries() {
    const now = Date.now();

    for (const [key, entry] of store.entries()) {
        if (entry.resetAt <= now) {
            store.delete(key);
        }
    }
}
