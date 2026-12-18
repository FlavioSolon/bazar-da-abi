interface Bucket {
	count: number;
	resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function getClientIp(request: Request): string {
	return (
		request.headers.get('cf-connecting-ip') ||
		request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
		request.headers.get('x-real-ip') ||
		'unknown'
	);
}

export function checkRateLimit(
	key: string,
	maxRequests: number,
	windowMs: number
): { allowed: boolean; retryAfterSec: number } {
	const now = Date.now();
	const current = buckets.get(key);

	if (buckets.size > 5000) {
		for (const [k, v] of buckets.entries()) {
			if (v.resetAt <= now) buckets.delete(k);
		}
	}

	if (!current || current.resetAt <= now) {
		buckets.set(key, { count: 1, resetAt: now + windowMs });
		return { allowed: true, retryAfterSec: 0 };
	}

	if (current.count >= maxRequests) {
		return {
			allowed: false,
			retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000))
		};
	}

	current.count += 1;
	return { allowed: true, retryAfterSec: 0 };
}
