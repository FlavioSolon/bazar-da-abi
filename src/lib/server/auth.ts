import crypto from 'node:crypto';
import { getEnv } from './env';

export const ADMIN_COOKIE_NAME = 'agaragem_admin_session';
const DEFAULT_ADMIN_HASH = '48b84784cebeafe121c45c3df3268b2aab2698e2ff4fff2d5465e217eeb71be5';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function getExpectedPasswordHash(): string {
	return getEnv('ADMIN_PASSWORD_HASH', DEFAULT_ADMIN_HASH).trim().toLowerCase();
}

function getSessionSecret(): string {
	return (
		getEnv('ADMIN_SESSION_SECRET') ||
		getEnv('SUPABASE_JWT_SECRET') ||
		getExpectedPasswordHash()
	);
}

export function verifyAdminPassword(password: string): boolean {
	if (!password || typeof password !== 'string') return false;
	const candidate = crypto
		.createHash('sha256')
		.update(password.trim().toLowerCase())
		.digest('hex');
	const expected = getExpectedPasswordHash();

	if (candidate.length !== expected.length) return false;
	return crypto.timingSafeEqual(Buffer.from(candidate, 'utf8'), Buffer.from(expected, 'utf8'));
}

function signPayload(encodedPayload: string): string {
	return crypto
		.createHmac('sha256', getSessionSecret())
		.update(encodedPayload)
		.digest('base64url');
}

export function createSessionToken(): string {
	const payload = {
		role: 'admin',
		exp: Date.now() + SESSION_TTL_MS
	};
	const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
	const sig = signPayload(encoded);
	return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): boolean {
	if (!token || typeof token !== 'string') return false;
	const parts = token.split('.');
	if (parts.length !== 2) return false;

	const [encoded, sig] = parts;
	if (!encoded || !sig) return false;

	const expectedSig = signPayload(encoded);
	if (sig.length !== expectedSig.length) return false;
	if (!crypto.timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expectedSig, 'utf8'))) {
		return false;
	}

	try {
		const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
			role?: string;
			exp?: number;
		};
		return payload.role === 'admin' && typeof payload.exp === 'number' && payload.exp > Date.now();
	} catch {
		return false;
	}
}

export function getSessionCookieOptions(isSecure: boolean) {
	return {
		path: '/',
		httpOnly: true,
		sameSite: 'lax' as const,
		secure: isSecure,
		maxAge: Math.floor(SESSION_TTL_MS / 1000)
	};
}
