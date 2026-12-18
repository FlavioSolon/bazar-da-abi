import type { APIRoute } from 'astro';
import { getSiteUrl } from '../lib/seo';

export const GET: APIRoute = async ({ site }) => {
	const siteUrl = getSiteUrl(site);

	const agents = [
		'*',
		'Googlebot',
		'Google-Extended',
		'OAI-SearchBot',
		'GPTBot',
		'ChatGPT-User',
		'PerplexityBot',
		'ClaudeBot',
		'Claude-SearchBot',
		'Applebot'
	];

	const blocks = agents.flatMap((agent) => [
		`User-agent: ${agent}`,
		'Allow: /',
		'Disallow: /admin',
		'Disallow: /api/',
		'Disallow: /login',
		'Disallow: /checkout',
		'Disallow: /pedido/',
		''
	]);

	const body = [...blocks, `Sitemap: ${siteUrl}/sitemap.xml`].join('\n');

	return new Response(body, {
		status: 200,
		headers: {
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'public, max-age=3600'
		}
	});
};
