import type { APIRoute } from 'astro';
import { getSiteUrl } from '../lib/seo';

export const GET: APIRoute = async ({ site }) => {
	const siteUrl = getSiteUrl(site);

	const body = [
		'User-agent: *',
		'Allow: /',
		'Disallow: /admin',
		'Disallow: /api/',
		'Disallow: /login',
		'',
		'User-agent: Googlebot',
		'Allow: /',
		'',
		'User-agent: OAI-SearchBot',
		'Allow: /',
		'',
		'User-agent: GPTBot',
		'Allow: /',
		'',
		'User-agent: PerplexityBot',
		'Allow: /',
		'',
		'User-agent: ClaudeBot',
		'Allow: /',
		'',
		'User-agent: Applebot',
		'Allow: /',
		'',
		`Sitemap: ${siteUrl}/sitemap.xml`
	].join('\n');

	return new Response(body, {
		status: 200,
		headers: {
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'public, max-age=3600'
		}
	});
};
