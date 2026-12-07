import type { APIRoute } from 'astro';
import type { CategoryItem } from '../../../../lib/siteConfig';
import { getCategories, saveCategories } from '../../../../lib/server/siteConfig';

export const PUT: APIRoute = async ({ request }) => {
	try {
		const body = (await request.json().catch(() => ({}))) as { ids?: string[] };
		if (!Array.isArray(body.ids)) {
			return new Response(JSON.stringify({ error: 'Lista de IDs inválida.' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const current = await getCategories();
		const byId = new Map(current.map((c) => [c.id, c]));
		const reordered: CategoryItem[] = [];
		const added = new Set<string>();

		for (const id of body.ids) {
			const found = byId.get(id);
			if (found && !added.has(id)) {
				added.add(id);
				reordered.push({ ...found, position: reordered.length });
			}
		}

		for (const item of current) {
			if (!added.has(item.id)) {
				reordered.push({ ...item, position: reordered.length });
			}
		}

		const categories = await saveCategories(reordered);
		return new Response(JSON.stringify({ categories }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		});
	} catch (err) {
		return new Response(JSON.stringify({ error: (err as Error).message || 'Erro ao reordenar categorias.' }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};
