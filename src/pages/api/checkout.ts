import type { APIRoute } from 'astro';
import { z } from 'zod';
import { isValidBrPhone, isValidCep, isValidCpf, normalizeCep } from '../../lib/checkout';
import {
	CheckoutConflictError,
	CheckoutGatewayError,
	CheckoutValidationError,
	createOrderAndCheckout
} from '../../lib/server/orders';
import { checkRateLimit, getClientIp } from '../../lib/server/rateLimit';

const checkoutSchema = z.object({
	productIds: z.array(z.coerce.number().int().positive()).min(1, 'Selecione ao menos uma peca.').max(30),
	customer: z.object({
		name: z.string().trim().min(3, 'Informe seu nome completo.').max(120),
		email: z.string().trim().max(160).pipe(z.email('Informe um e-mail valido.')),
		phone: z
			.string()
			.trim()
			.refine((val) => isValidBrPhone(val), 'Informe um WhatsApp valido com DDD.'),
		taxId: z
			.string()
			.trim()
			.refine((val) => isValidCpf(val), 'Informe um CPF valido.')
	}),
	address: z.object({
		cep: z
			.string()
			.trim()
			.refine((val) => isValidCep(normalizeCep(val)), 'Informe um CEP valido com 8 digitos.'),
		street: z.string().trim().min(2, 'Informe a rua ou avenida.').max(160),
		number: z.string().trim().min(1, 'Informe o numero do endereco.').max(30),
		complement: z.string().trim().max(120).optional().default(''),
		district: z.string().trim().min(2, 'Informe o bairro.').max(120),
		city: z.string().trim().min(2).max(120).optional().default('Manaus'),
		state: z.string().trim().min(2).max(2).optional().default('AM')
	}),
	shippingMethod: z.enum(['manaus_flat', 'pickup', 'national_quote']).default('manaus_flat'),
	acceptedTerms: z.literal(true, {
		message: 'Confirme a leitura dos Termos de Uso e Politica de Trocas.'
	}),
	website: z.string().optional().default('') // Honeypot field
});

export const POST: APIRoute = async ({ request }) => {
	const ip = getClientIp(request);
	const rl = checkRateLimit(`checkout:${ip}`, 12, 60_000);
	if (!rl.allowed) {
		return new Response(
			JSON.stringify({
				error: 'Muitas tentativas de checkout em sequência. Aguarde alguns instantes.'
			}),
			{
				status: 429,
				headers: {
					'Content-Type': 'application/json',
					'Retry-After': String(rl.retryAfterSec)
				}
			}
		);
	}

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return new Response(JSON.stringify({ error: 'Corpo da requisicao invalido.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	const parsed = checkoutSchema.safeParse(body);
	if (!parsed.success) {
		const firstIssue = parsed.error.issues[0];
		return new Response(
			JSON.stringify({
				error: firstIssue?.message || 'Verifique os dados informados no formulario.',
				field: firstIssue?.path?.join('.') || null
			}),
			{
				status: 400,
				headers: { 'Content-Type': 'application/json' }
			}
		);
	}

	if (parsed.data.website.trim().length > 0) {
		return new Response(JSON.stringify({ error: 'Requisicao rejeitada.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	try {
		const result = await createOrderAndCheckout({
			productIds: parsed.data.productIds,
			customer: parsed.data.customer,
			address: parsed.data.address,
			shippingMethod: parsed.data.shippingMethod,
			acceptedTerms: true
		});

		return new Response(JSON.stringify(result), {
			status: 201,
			headers: {
				'Content-Type': 'application/json',
				'Cache-Control': 'no-store'
			}
		});
	} catch (err) {
		if (err instanceof CheckoutConflictError) {
			return new Response(
				JSON.stringify({
					error: err.message,
					unavailableIds: err.unavailableIds
				}),
				{
					status: 409,
					headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
				}
			);
		}
		if (err instanceof CheckoutValidationError) {
			return new Response(
				JSON.stringify({
					error: err.message,
					code: err.code
				}),
				{
					status: err.status,
					headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
				}
			);
		}
		if (err instanceof CheckoutGatewayError) {
			return new Response(
				JSON.stringify({
					error: err.message
				}),
				{
					status: 502,
					headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
				}
			);
		}

		console.error('Unexpected checkout error:', err);
		return new Response(
			JSON.stringify({ error: 'Erro interno ao processar o pedido. Tente novamente.' }),
			{
				status: 500,
				headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
			}
		);
	}
};
