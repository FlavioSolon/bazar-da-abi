import type { APIRoute } from 'astro';
import { getPublicOrderStatus } from '../../../../lib/server/orders';

export const GET: APIRoute = async ({ params }) => {
	const token = params.token?.trim() || '';
	const order = await getPublicOrderStatus(token);

	if (!order) {
		return new Response(JSON.stringify({ error: 'Pedido nao encontrado.' }), {
			status: 404,
			headers: {
				'Content-Type': 'application/json',
				'Cache-Control': 'no-store'
			}
		});
	}

	return new Response(JSON.stringify({ order }), {
		status: 200,
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': 'no-store'
		}
	});
};
