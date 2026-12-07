import type { APIRoute } from 'astro';
import { getDisplayCategory, normalizeCategoryKey } from '../../../../lib/catalog';
import {
	getCategories,
	getCategoryProductCounts,
	reassignProductsFromCategory,
	saveCategories,
	syncProductsCategoryRename
} from '../../../../lib/server/siteConfig';

export const PATCH: APIRoute = async ({ params, request }) => {
	try {
		const id = params.id;
		if (!id) {
			return new Response(JSON.stringify({ error: 'ID da categoria ausente.' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const body = (await request.json().catch(() => ({}))) as { name?: string };
		const rawName = (body.name || '').trim();
		const cleanName = getDisplayCategory(rawName);
		const normalized = normalizeCategoryKey(cleanName);

		if (!rawName || !cleanName || !normalized || normalized === 'todos') {
			return new Response(JSON.stringify({ error: 'Nome de categoria inválido.' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const existingList = await getCategories();
		const target = existingList.find((c) => c.id === id);
		if (!target) {
			return new Response(JSON.stringify({ error: 'Categoria não encontrada.' }), {
				status: 404,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const duplicate = existingList.find(
			(c) => c.id !== id && normalizeCategoryKey(c.name) === normalized
		);
		if (duplicate) {
			return new Response(JSON.stringify({ error: 'Já existe outra categoria com esse nome.' }), {
				status: 409,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		let updatedProducts = 0;
		if (target.name !== cleanName) {
			updatedProducts = await syncProductsCategoryRename(target.name, cleanName);
		}

		const nextList = existingList.map((c) => (c.id === id ? { ...c, name: cleanName } : c));
		const categories = await saveCategories(nextList);
		const updatedCategory = categories.find((c) => c.id === id) || { ...target, name: cleanName };
		const productCounts = await getCategoryProductCounts(categories);

		return new Response(
			JSON.stringify({
				category: updatedCategory,
				categories,
				productCounts,
				updatedProducts
			}),
			{
				status: 200,
				headers: { 'Content-Type': 'application/json' }
			}
		);
	} catch (err) {
		return new Response(JSON.stringify({ error: (err as Error).message || 'Erro ao renomear categoria.' }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};

export const DELETE: APIRoute = async ({ params, request, url }) => {
	try {
		const id = params.id;
		if (!id) {
			return new Response(JSON.stringify({ error: 'ID da categoria ausente.' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const body = (await request.json().catch(() => ({}))) as { reassignTo?: string };
		const reassignRaw = body.reassignTo ?? url.searchParams.get('reassignTo') ?? 'Acervo';

		const existingList = await getCategories();
		const target = existingList.find((c) => c.id === id);
		if (!target) {
			return new Response(JSON.stringify({ error: 'Categoria não encontrada.' }), {
				status: 404,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		let targetCategory = getDisplayCategory(reassignRaw) || 'Acervo';
		if (normalizeCategoryKey(targetCategory) === normalizeCategoryKey(target.name)) {
			targetCategory = 'Acervo';
		}

		const reassignedProducts = await reassignProductsFromCategory(target.name, targetCategory);
		const nextList = existingList.filter((c) => c.id !== id);
		const categories = await saveCategories(nextList);
		const productCounts = await getCategoryProductCounts(categories);

		return new Response(
			JSON.stringify({
				ok: true,
				categories,
				productCounts,
				reassignedProducts
			}),
			{
				status: 200,
				headers: { 'Content-Type': 'application/json' }
			}
		);
	} catch (err) {
		return new Response(JSON.stringify({ error: (err as Error).message || 'Erro ao excluir categoria.' }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};
