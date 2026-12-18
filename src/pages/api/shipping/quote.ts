import type { APIRoute } from 'astro';
import { z } from 'zod';
import { checkRateLimit, getClientIp } from '../../../lib/server/rateLimit';
import { quoteShipping } from '../../../lib/server/shipping';

const quoteSchema = z.object({
	productIds: z.array(z.coerce.number().int().positive()).min(1).max(40),
	cep: z.string().min(8).max(16)
});

export const POST: APIRoute = async ({ request }) => {
	const ip = getClientIp(request);
	const rl = checkRateLimit(`quote:${ip}`, 40, 60_000);
	if (!rl.allowed) {
		return new Response(
			JSON.stringify({ error: 'Muitas consultas de CEP. Aguarde alguns segundos.' }),
			{
				status: 429,
				headers: {
					'Content-Type': 'application/json',
					'Retry-After': String(rl.retryAfterSec)
				}
			}
		);
	}

	try {
		const raw = await request.json();
		const parsed = quoteSchema.safeParse(raw);
		if (!parsed.success) {
			return new Response(
				JSON.stringify({
					eligible: false,
					manausOnly: true,
					reason: 'INVALID_CEP',
					message: 'Informe um CEP valido com 8 digitos e pelo menos uma peca.',
					address: null,
					options: []
				}),
				{ status: 400, headers: { 'Content-Type': 'application/json' } }
			);
		}

		const result = await quoteShipping({
			productIds: parsed.data.productIds,
			destinationCep: parsed.data.cep
		});

		return new Response(JSON.stringify(result), {
			status: 200,
			headers: {
				'Content-Type': 'application/json',
				'Cache-Control': 'no-store'
			}
		});
	} catch {
		return new Response(
			JSON.stringify({
				eligible: false,
				manausOnly: true,
				reason: 'INVALID_CEP',
				message: 'Nao foi possivel consultar o CEP no momento.',
				address: null,
				options: []
			}),
			{ status: 400, headers: { 'Content-Type': 'application/json' } }
		);
	}
};
