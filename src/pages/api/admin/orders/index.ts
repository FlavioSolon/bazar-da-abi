import type { APIRoute } from 'astro';
import { listAdminOrders } from '../../../../lib/server/orders';

export const GET: APIRoute = async ({ url }) => {
	const status = url.searchParams.get('status') || 'all';
	const { orders, error } = await listAdminOrders(status);
	if (error) {
		return new Response(JSON.stringify({ orders: [], error }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
	return new Response(JSON.stringify({ orders }), {
		status: 200,
		headers: { 'Content-Type': 'application/json' }
	});
};
