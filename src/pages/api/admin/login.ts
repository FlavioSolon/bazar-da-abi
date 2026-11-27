import type { APIRoute } from 'astro';
import {
	ADMIN_COOKIE_NAME,
	createSessionToken,
	getSessionCookieOptions,
	verifyAdminPassword
} from '../../../lib/server/auth';

export const POST: APIRoute = async ({ request, cookies, url }) => {
	try {
		const body = (await request.json()) as { password?: string };
		const password = body?.password ?? '';

		if (!verifyAdminPassword(password)) {
			return new Response(JSON.stringify({ error: 'Senha incorreta. Tente novamente.' }), {
				status: 401,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const token = createSessionToken();
		const isSecure = url.protocol === 'https:';
		cookies.set(ADMIN_COOKIE_NAME, token, getSessionCookieOptions(isSecure));

		return new Response(JSON.stringify({ ok: true }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		});
	} catch {
		return new Response(JSON.stringify({ error: 'Requisição inválida.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};
