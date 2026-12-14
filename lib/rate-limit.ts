type RateLimitBucket = {
    timestamps: number[];
};

const MAX_TRACKED_KEYS = 2000;

const globalForRateLimit = global as unknown as {
    rateLimitStoreV1?: Map<string, RateLimitBucket>;
};

const buckets: Map<string, RateLimitBucket> =
    globalForRateLimit.rateLimitStoreV1 || new Map<string, RateLimitBucket>();

if (process.env.NODE_ENV !== 'production') {
    globalForRateLimit.rateLimitStoreV1 = buckets;
}

export function sanitizeSessionId(raw?: string | null): string {
    if (!raw) return 'default';
    const cleaned = raw.trim();
    if (/^[a-zA-Z0-9_-]{4,48}$/.test(cleaned)) {
        return cleaned;
    }
    return 'default';
}

export function getSessionIdFromRequest(req: Request): string {
    const headerId = req.headers.get('x-session-id');
    return sanitizeSessionId(headerId);
}

export function getClientIdentifier(req: Request, sessionId?: string): string {
    const forwarded = req.headers.get('x-forwarded-for');
    if (forwarded) {
        const firstIp = forwarded.split(',')[0]?.trim();
        if (firstIp) return `ip:${firstIp}`;
    }

    const realIp = req.headers.get('x-real-ip')?.trim();
    if (realIp) return `ip:${realIp}`;

    return `sess:${sanitizeSessionId(sessionId)}`;
}

export type RateLimitResult = {
    allowed: boolean;
    limit: number;
    remaining: number;
    retryAfterSeconds: number;
};

export function checkRateLimit(params: {
    key: string;
    limit: number;
    windowMs: number;
}): RateLimitResult {
    const { key, limit, windowMs } = params;
    if (limit <= 0) {
        return { allowed: true, limit: 0, remaining: 9999, retryAfterSeconds: 0 };
    }

    const now = Date.now();
    const cutoff = now - windowMs;

    // تنظيف تلقائي للذاكرة إذا زاد عدد المفاتيح عن الحد الأقصى
    if (buckets.size > MAX_TRACKED_KEYS) {
        for (const [k, bucket] of buckets.entries()) {
            const active = bucket.timestamps.filter((ts) => ts > cutoff);
            if (active.length === 0) {
                buckets.delete(k);
            } else {
                bucket.timestamps = active;
            }
        }
    }

    const existing = buckets.get(key);
    const activeTimestamps = existing
        ? existing.timestamps.filter((ts) => ts > cutoff)
        : [];

    if (activeTimestamps.length >= limit) {
        const oldestActive = activeTimestamps[0] ?? now;
        const retryAfterMs = Math.max(1000, oldestActive + windowMs - now);
        buckets.set(key, { timestamps: activeTimestamps });
        return {
            allowed: false,
            limit,
            remaining: 0,
            retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
    }

    activeTimestamps.push(now);
    buckets.set(key, { timestamps: activeTimestamps });

    return {
        allowed: true,
        limit,
        remaining: Math.max(0, limit - activeTimestamps.length),
        retryAfterSeconds: 0,
    };
}

export function getRateLimitConfig() {
    const parsePositiveInt = (val: string | undefined, fallback: number) => {
        const n = Number(val);
        return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
    };

    return {
        chatPerHour: parsePositiveInt(process.env.RATE_LIMIT_CHAT_PER_HOUR, 20),
        uploadPerHour: parsePositiveInt(process.env.RATE_LIMIT_UPLOAD_PER_HOUR, 4),
        policyPerHour: parsePositiveInt(process.env.RATE_LIMIT_POLICY_PER_HOUR, 25),
        windowMs: 60 * 60 * 1000, // 1 hour
    };
}
