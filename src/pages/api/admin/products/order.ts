import type { APIRoute } from 'astro';
import { getSupabaseAdminClient } from '../../../../lib/server/supabase';

export const PUT: APIRoute = async ({ request }) => {
	try {
		const body = (await request.json()) as {
			order?: Array<{ id: number; position: number }>;
		};

		if (!Array.isArray(body?.order) || body.order.length === 0) {
			return new Response(JSON.stringify({ error: 'Dados de ordenação inválidos.' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const supabase = getSupabaseAdminClient();
		const results = await Promise.all(
			body.order.map((item) =>
				supabase.from('products').update({ position: item.position }).eq('id', item.id)
			)
		);

		if (results.some((r) => r.error)) {
			return new Response(JSON.stringify({ error: 'Erro ao salvar a ordem.' }), {
				status: 500,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		return new Response(JSON.stringify({ ok: true }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		});
	} catch {
		return new Response(JSON.stringify({ error: 'Formato de dados inválido.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};
