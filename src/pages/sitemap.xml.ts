import type { APIRoute } from 'astro';
import { getPublicProducts } from '../lib/server/products';
import { getCategories } from '../lib/server/siteConfig';
import { getAvailableCategories } from '../lib/catalog';
import { getSiteUrl } from '../lib/seo';

function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

export const GET: APIRoute = async ({ site }) => {
	const siteUrl = getSiteUrl(site);
	const [{ products }, managed] = await Promise.all([getPublicProducts(), getCategories()]);
	const nowIso = new Date().toISOString();

	const categories = getAvailableCategories(
		products,
		managed.map((c) => c.name)
	).filter((c) => c !== 'Todos');

	const entries: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [
		{ loc: `${siteUrl}/`, lastmod: nowIso, changefreq: 'daily', priority: '1.0' },
		{ loc: `${siteUrl}/sobre`, lastmod: nowIso, changefreq: 'monthly', priority: '0.7' }
	];

	for (const cat of categories) {
		entries.push({
			loc: `${siteUrl}/?categoria=${encodeURIComponent(cat)}`,
			lastmod: nowIso,
			changefreq: 'daily',
			priority: '0.6'
		});
	}

	for (const p of products) {
		entries.push({
			loc: `${siteUrl}/peca/${p.id}`,
			lastmod: p.created_at ? new Date(p.created_at).toISOString() : nowIso,
			changefreq: 'weekly',
			priority: '0.8'
		});
	}

	const xml = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...entries.map(
			(e) =>
				`  <url>\n    <loc>${escapeXml(e.loc)}</loc>\n    <lastmod>${escapeXml(e.lastmod)}</lastmod>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`
		),
		'</urlset>'
	].join('\n');

	return new Response(xml, {
		status: 200,
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
			'Cache-Control': 'public, max-age=3600'
		}
	});
};
