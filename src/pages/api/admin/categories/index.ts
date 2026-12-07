import type { APIRoute } from 'astro';
import { getDisplayCategory, normalizeCategoryKey } from '../../../../lib/catalog';
import { slugifyCategoryId } from '../../../../lib/siteConfig';
import {
	getCategories,
	getCategoryProductCounts,
	saveCategories
} from '../../../../lib/server/siteConfig';

export const GET: APIRoute = async () => {
	try {
		const categories = await getCategories();
		const productCounts = await getCategoryProductCounts(categories);
		return new Response(JSON.stringify({ categories, productCounts }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		});
	} catch (err) {
		return new Response(JSON.stringify({ error: (err as Error).message }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};

export const POST: APIRoute = async ({ request }) => {
	try {
		const body = (await request.json().catch(() => ({}))) as { name?: string };
		const cleanName = getDisplayCategory(body.name || '');

		if (!body.name?.trim() || !cleanName || cleanName === 'Acervo' && body.name.trim().toLowerCase() !== 'acervo') {
			return new Response(JSON.stringify({ error: 'Informe um nome válido para a categoria.' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const normalized = normalizeCategoryKey(cleanName);
		if (!normalized || normalized === 'todos') {
			return new Response(JSON.stringify({ error: '"Todos" é reservado pelo catálogo.' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const existing = await getCategories();
		if (existing.some((c) => normalizeCategoryKey(c.name) === normalized)) {
			return new Response(JSON.stringify({ error: 'Já existe uma categoria com esse nome.' }), {
				status: 409,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const existingIds = new Set(existing.map((c) => c.id));
		let newId = slugifyCategoryId(cleanName);
		if (existingIds.has(newId)) {
			newId = `${newId}-${Date.now().toString(36)}`;
		}

		const newCategory = {
			id: newId,
			name: cleanName,
			position: existing.length
		};

		const categories = await saveCategories([...existing, newCategory]);
		const productCounts = await getCategoryProductCounts(categories);

		return new Response(JSON.stringify({ category: newCategory, categories, productCounts }), {
			status: 201,
			headers: { 'Content-Type': 'application/json' }
		});
	} catch (err) {
		return new Response(JSON.stringify({ error: (err as Error).message || 'Erro ao criar categoria.' }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};
