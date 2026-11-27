import type { APIRoute } from 'astro';
import { ADMIN_COOKIE_NAME } from '../../../lib/server/auth';

export const POST: APIRoute = async ({ cookies }) => {
	cookies.delete(ADMIN_COOKIE_NAME, { path: '/' });
	return new Response(JSON.stringify({ ok: true }), {
		status: 200,
		headers: { 'Content-Type': 'application/json' }
	});
};
