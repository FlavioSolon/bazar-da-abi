import type { APIRoute } from 'astro';
import { getSupabaseAdminClient } from '../../../../../lib/server/supabase';

export const PATCH: APIRoute = async ({ params, request }) => {
	const id = params.id;
	if (!id) {
		return new Response(JSON.stringify({ error: 'ID do produto inválido.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	try {
		const body = (await request.json()) as { is_visible?: boolean };
		if (typeof body?.is_visible !== 'boolean') {
			return new Response(JSON.stringify({ error: 'Valor de visibilidade inválido.' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const supabase = getSupabaseAdminClient();
		const { data, error } = await supabase
			.from('products')
			.update({ is_visible: body.is_visible })
			.eq('id', id)
			.select('*')
			.single();

		if (error) {
			return new Response(JSON.stringify({ error: 'Erro ao alterar visibilidade.' }), {
				status: 500,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		return new Response(JSON.stringify({ product: data }), {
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
