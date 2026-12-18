import crypto from 'node:crypto';
import type { APIRoute } from 'astro';
import { getEnv } from '../../../lib/server/env';
import { releaseExpiredReservations } from '../../../lib/server/orders';

function safeEqual(a: string, b: string): boolean {
	const bufA = Buffer.from(a, 'utf8');
	const bufB = Buffer.from(b, 'utf8');
	if (bufA.length !== bufB.length) return false;
	return crypto.timingSafeEqual(bufA, bufB);
}

export const POST: APIRoute = async ({ request }) => {
	const expected = getEnv('INTERNAL_CRON_SECRET').trim();
	const auth = (request.headers.get('authorization') || '').trim();
	const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';

	if (!expected || !token || !safeEqual(token, expected)) {
		return new Response(JSON.stringify({ error: 'Nao autorizado.' }), {
			status: 401,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	const result = await releaseExpiredReservations();
	return new Response(JSON.stringify({ ok: true, ...result }), {
		status: 200,
		headers: { 'Content-Type': 'application/json' }
	});
};
