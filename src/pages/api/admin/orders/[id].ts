import type { APIRoute } from 'astro';
import { z } from 'zod';
import { CheckoutValidationError, updateAdminOrder } from '../../../../lib/server/orders';

const patchSchema = z.object({
	status: z.enum(['preparing', 'shipped', 'delivered', 'canceled']).optional(),
	trackingCode: z.string().max(120).nullable().optional()
});

export const POST: APIRoute = async ({ params, request }) => {
	const id = params.id?.trim();
	if (!id) {
		return new Response(JSON.stringify({ error: 'ID do pedido invalido.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	let raw: unknown;
	try {
		raw = await request.json();
	} catch {
		return new Response(JSON.stringify({ error: 'JSON invalido.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	const parsed = patchSchema.safeParse(raw);
	if (!parsed.success) {
		return new Response(JSON.stringify({ error: 'Dados invalidos para atualizar pedido.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	try {
		const order = await updateAdminOrder(id, parsed.data);
		return new Response(JSON.stringify({ order }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		});
	} catch (err) {
		if (err instanceof CheckoutValidationError) {
			return new Response(JSON.stringify({ error: err.message }), {
				status: err.status,
				headers: { 'Content-Type': 'application/json' }
			});
		}
		console.error('Error updating admin order:', err);
		return new Response(JSON.stringify({ error: 'Erro ao atualizar pedido.' }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};
