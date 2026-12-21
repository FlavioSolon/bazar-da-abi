import type { APIRoute } from 'astro';
import {
	isAbacatePayConfigured,
	listAbacateProducts,
	syncCatalogProductToAbacatePay,
	type AbacatePayProduct
} from '../../../../lib/server/abacatepay';
import { getEnv } from '../../../../lib/server/env';
import { getSupabaseAdminClient } from '../../../../lib/server/supabase';

export const POST: APIRoute = async () => {
	if (!isAbacatePayConfigured()) {
		return new Response(
			JSON.stringify({ ok: false, error: 'ABACATEPAY_API_KEY não configurada no servidor.' }),
			{ status: 500, headers: { 'Content-Type': 'application/json' } }
		);
	}

	try {
		const supabase = getSupabaseAdminClient();
		const [{ data: products, error: dbErr }, remoteProducts] = await Promise.all([
			supabase
				.from('products')
				.select('id, title, price, category, description, image_1, abacatepay_product_id')
				.order('id', { ascending: true }),
			listAbacateProducts()
		]);

		if (dbErr) {
			throw new Error(`Erro ao ler produtos no Supabase: ${dbErr.message}`);
		}

		const activeById = new Map<string, AbacatePayProduct>();
		const activeByExternalId = new Map<string, AbacatePayProduct>();
		for (const rp of remoteProducts) {
			if (rp.status === 'ARCHIVED') continue;
			activeById.set(rp.id, rp);
			if (rp.externalId) {
				activeByExternalId.set(rp.externalId, rp);
			}
		}

		const list = products || [];
		let created = 0;
		let reused = 0;
		let recreated = 0;
		let skipped = 0;
		const errors: Array<{ id: number; title: string; error: string }> = [];

		let cursor = 0;
		const concurrency = 4;

		async function worker() {
			while (true) {
				const idx = cursor++;
				if (idx >= list.length) return;
				const p = list[idx];
				const res = await syncCatalogProductToAbacatePay(p, {
					activeById,
					activeByExternalId
				});

				if (res.ok && res.abacateProductId) {
					if (p.abacatepay_product_id !== res.abacateProductId) {
						await supabase
							.from('products')
							.update({ abacatepay_product_id: res.abacateProductId })
							.eq('id', p.id);
					}
					if (res.action === 'created') created++;
					else if (res.action === 'recreated') recreated++;
					else reused++;
				} else if (res.action === 'skipped') {
					skipped++;
				} else {
					errors.push({ id: p.id, title: p.title, error: res.error || 'Falha desconhecida' });
				}
			}
		}

		await Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, worker));

		return new Response(
			JSON.stringify({
				ok: errors.length === 0,
				env: getEnv('ABACATEPAY_ENV', 'sandbox'),
				total: list.length,
				created,
				reused,
				recreated,
				skipped,
				failed: errors.length,
				errors
			}),
			{ status: 200, headers: { 'Content-Type': 'application/json' } }
		);
	} catch (err) {
		console.error('AbacatePay bulk sync failed:', err);
		return new Response(
			JSON.stringify({ ok: false, error: (err as Error).message || 'Erro ao sincronizar catálogo.' }),
			{ status: 500, headers: { 'Content-Type': 'application/json' } }
		);
	}
};
