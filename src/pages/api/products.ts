import type { APIRoute } from 'astro';
import { getPublicProducts } from '../../lib/server/products';
import { matchesCategory, parsePrice } from '../../lib/catalog';

export const GET: APIRoute = async ({ url }) => {
	const { products, error } = await getPublicProducts();
	if (error) {
		return new Response(JSON.stringify({ products: [], error }), {
			status: 503,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	const q = (url.searchParams.get('q') || '').trim().toLowerCase();
	const categoria = url.searchParams.get('categoria') || 'Todos';
	const tamanho = (url.searchParams.get('tamanho') || '').trim();
	const precoMax = parseFloat(url.searchParams.get('precoMax') || '0');
	const ordem = url.searchParams.get('ordem') || 'newest';

	const filtered = products
		.filter((p) => {
			if (!matchesCategory(p.category, categoria)) return false;
			if (q) {
				const haystack = [p.title, p.category, p.description, p.color, p.size]
					.filter(Boolean)
					.join(' ')
					.toLowerCase();
				if (!haystack.includes(q)) return false;
			}
			if (tamanho && (p.size || '').toLowerCase() !== tamanho.toLowerCase()) return false;
			if (precoMax > 0 && parsePrice(p.price) > precoMax) return false;
			return true;
		})
		.sort((a, b) => {
			if (ordem === 'price-asc') return parsePrice(a.price) - parsePrice(b.price);
			if (ordem === 'price-desc') return parsePrice(b.price) - parsePrice(a.price);
			const posA = a.position !== null && a.position !== undefined ? a.position : 999999;
			const posB = b.position !== null && b.position !== undefined ? b.position : 999999;
			if (posA !== posB) return posA - posB;
			return b.id - a.id;
		});

	return new Response(JSON.stringify({ products: filtered }), {
		status: 200,
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': 'public, max-age=0, must-revalidate'
		}
	});
};
