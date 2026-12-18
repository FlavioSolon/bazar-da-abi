import type { APIRoute } from 'astro';
import { z } from 'zod';
import { isValidCep, normalizeCep } from '../../../lib/checkout';
import { getStoreSettings, updateStoreSettings } from '../../../lib/server/storeSettings';

const updateSchema = z.object({
	manausOnly: z.boolean().optional(),
	flatShippingManausCents: z.coerce.number().int().min(0).max(500_000).optional(),
	allowPickup: z.boolean().optional(),
	defaultOriginCep: z
		.string()
		.optional()
		.refine((val) => val === undefined || isValidCep(normalizeCep(val)), 'CEP padrao invalido.'),
	reservationMinutes: z.coerce.number().int().min(5).max(120).optional()
});

export const GET: APIRoute = async () => {
	const settings = await getStoreSettings();
	return new Response(JSON.stringify({ settings }), {
		status: 200,
		headers: { 'Content-Type': 'application/json' }
	});
};

export const PUT: APIRoute = async ({ request }) => {
	let raw: unknown;
	try {
		raw = await request.json();
	} catch {
		return new Response(JSON.stringify({ error: 'JSON invalido.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	const parsed = updateSchema.safeParse(raw);
	if (!parsed.success) {
		const msg = parsed.error.issues[0]?.message || 'Configuracao invalida.';
		return new Response(JSON.stringify({ error: msg }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	try {
		const settings = await updateStoreSettings(parsed.data);
		return new Response(JSON.stringify({ settings }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		});
	} catch (err) {
		console.error('Error updating store settings:', err);
		return new Response(
			JSON.stringify({ error: (err as Error).message || 'Erro ao salvar configuracoes.' }),
			{ status: 500, headers: { 'Content-Type': 'application/json' } }
		);
	}
};
