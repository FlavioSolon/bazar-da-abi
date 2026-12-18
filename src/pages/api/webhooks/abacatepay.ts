import type { APIRoute } from 'astro';
import { verifyAbacatePayWebhook } from '../../../lib/server/abacatepay';
import { CheckoutValidationError, processAbacatePayWebhook } from '../../../lib/server/orders';

export const POST: APIRoute = async ({ request, url }) => {
	let rawBody = '';
	try {
		rawBody = await request.text();
	} catch {
		return new Response(JSON.stringify({ error: 'Falha ao ler corpo da requisicao.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	const verification = verifyAbacatePayWebhook({
		rawBody,
		headers: request.headers,
		url
	});

	if (!verification.valid) {
		return new Response(
			JSON.stringify({ error: 'Webhook nao autorizado.', reason: verification.reason }),
			{
				status: 401,
				headers: { 'Content-Type': 'application/json' }
			}
		);
	}

	try {
		const preferredEventId = verification.webhookId || request.headers.get('webhook-id');
		const result = await processAbacatePayWebhook(rawBody, preferredEventId);
		return new Response(JSON.stringify({ received: true, ...result }), {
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
		console.error('Webhook processing error:', err);
		return new Response(JSON.stringify({ error: 'Erro interno ao processar webhook.' }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};
