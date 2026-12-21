import { defineMiddleware } from 'astro:middleware';
import { ADMIN_COOKIE_NAME, verifySessionToken } from './lib/server/auth';
import { setRuntimeEnv } from './lib/server/env';

export const onRequest = defineMiddleware(async (context, next) => {
	const runtime = (context.locals as { runtime?: { env?: Record<string, unknown> } }).runtime;
	setRuntimeEnv(runtime?.env);

	const hostname = context.url.hostname.toLowerCase();
	if (hostname === 'www.agaragem.online') {
		return new Response(null, {
			status: 301,
			headers: {
				Location: `https://agaragem.online${context.url.pathname}${context.url.search}`,
				'Cache-Control': 'public, max-age=3600'
			}
		});
	}

	const token = context.cookies.get(ADMIN_COOKIE_NAME)?.value;
	context.locals.isAdmin = verifySessionToken(token);

	const { pathname } = context.url;
	const isAdminApi = pathname.startsWith('/api/admin');
	const isAuthRoute = pathname === '/api/admin/login' || pathname === '/api/admin/logout';

	if (isAdminApi && !isAuthRoute && !context.locals.isAdmin) {
		return new Response(JSON.stringify({ error: 'Não autorizado.' }), {
			status: 401,
			headers: {
				'Content-Type': 'application/json',
				'Cache-Control': 'no-cache, no-store, must-revalidate'
			}
		});
	}

	const response = await next();

	if (pathname.startsWith('/admin') || isAdminApi) {
		response.headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
		response.headers.set('Pragma', 'no-cache');
		response.headers.set('Expires', '0');
	} else if (
		!pathname.startsWith('/api/') &&
		(response.headers.get('content-type') || '').toLowerCase().includes('text/html')
	) {
		const headers = new Headers(response.headers);
		headers.set('X-Developed-By', 'Flavio Solon (https://flaviosolon.com)');
		headers.append('Link', '<https://flaviosolon.com>; rel="author"');
		return new Response(response.body, {
			status: response.status,
			statusText: response.statusText,
			headers
		});
	}

	return response;
});
