import type { APIRoute } from 'astro';
import { parseProductCategories, serializeProductCategories } from '../../../../lib/catalog';
import { formatCep, isValidCep, normalizeCep } from '../../../../lib/checkout';
import {
	deleteAbacateProduct,
	syncCatalogProductToAbacatePay
} from '../../../../lib/server/abacatepay';
import { getStoreSettings } from '../../../../lib/server/storeSettings';
import { getSupabaseAdminClient } from '../../../../lib/server/supabase';
import { deleteProductImageByUrl, uploadProductImage } from '../../../../lib/server/storage';

function parsePositiveInt(val: FormDataEntryValue | null): number | null {
	if (val === null || val === undefined) return null;
	const s = val.toString().trim();
	if (!s) return null;
	const n = Number.parseInt(s, 10);
	return Number.isFinite(n) && n > 0 ? n : null;
}

export const PUT: APIRoute = async ({ params, request }) => {
	const id = params.id;
	if (!id) {
		return new Response(JSON.stringify({ error: 'ID do produto inválido.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	try {
		const settings = await getStoreSettings();
		const formData = await request.formData();
		const title = formData.get('title')?.toString().trim() || '';
		const price = formData.get('price')?.toString().trim() || '';
		const buy_link = formData.get('buy_link')?.toString().trim() || '';
		const category = serializeProductCategories(
			parseProductCategories(formData.get('category')?.toString() || '')
		);
		const description = formData.get('description')?.toString().trim() || null;
		const size = formData.get('size')?.toString().trim() || null;
		const color = formData.get('color')?.toString().trim() || null;
		const width = formData.get('width')?.toString().trim() || null;
		const length_cm = formData.get('length_cm')?.toString().trim() || null;
		const quantityRaw = parseInt(formData.get('quantity')?.toString() || '1', 10);
		const quantity = Number.isFinite(quantityRaw) && quantityRaw >= 0 ? quantityRaw : 1;

		const rawOriginCep = normalizeCep(
			formData.get('origin_cep')?.toString() || formData.get('origin_zip')?.toString()
		);
		const origin_cep = isValidCep(rawOriginCep) ? rawOriginCep : settings.defaultOriginCep;
		const origin_zip = formatCep(origin_cep);

		const allow_local_delivery =
			formData.has('allow_local_delivery')
				? formData.get('allow_local_delivery')?.toString() !== 'false'
				: true;
		const allow_national_shipping =
			formData.get('allow_national_shipping')?.toString() === 'true';

		const weight_g = parsePositiveInt(formData.get('weight_g'));
		const package_width_cm = parsePositiveInt(formData.get('package_width_cm'));
		const package_height_cm = parsePositiveInt(formData.get('package_height_cm'));
		const package_length_cm = parsePositiveInt(formData.get('package_length_cm'));

		if (!title || !price || !buy_link || !category) {
			return new Response(
				JSON.stringify({ error: 'Por favor, preencha todos os campos obrigatórios.' }),
				{ status: 400, headers: { 'Content-Type': 'application/json' } }
			);
		}

		const supabase = getSupabaseAdminClient();
		const { data: existing } = await supabase
			.from('products')
			.select('title, price, category, description, image_1, image_2, image_3, abacatepay_product_id')
			.eq('id', id)
			.single();

		if (!existing) {
			return new Response(JSON.stringify({ error: 'Produto não encontrado.' }), {
				status: 404,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const updates: Record<string, unknown> = {
			title,
			price,
			buy_link,
			category,
			description,
			size,
			color,
			width,
			length_cm,
			quantity,
			origin_zip,
			owner_type: 'store',
			origin_cep,
			allow_local_delivery,
			allow_national_shipping,
			weight_g,
			package_width_cm,
			package_height_cm,
			package_length_cm
		};

		const filesToDeleteAfterUpdate: string[] = [];
		const uploadedUrls: string[] = [];

		try {
			const i1 = formData.get('image_1') as File | null;
			const i2 = formData.get('image_2') as File | null;
			const i3 = formData.get('image_3') as File | null;
			const remove2 = formData.get('remove_image_2')?.toString() === 'true';
			const remove3 = formData.get('remove_image_3')?.toString() === 'true';

			if (i1 && typeof i1 !== 'string' && i1.size > 0) {
				const url = await uploadProductImage(i1);
				if (url) {
					updates.image_1 = url;
					uploadedUrls.push(url);
					if (existing.image_1) filesToDeleteAfterUpdate.push(existing.image_1);
				}
			}

			if (i2 && typeof i2 !== 'string' && i2.size > 0) {
				const url = await uploadProductImage(i2);
				if (url) {
					updates.image_2 = url;
					uploadedUrls.push(url);
					if (existing.image_2) filesToDeleteAfterUpdate.push(existing.image_2);
				}
			} else if (remove2 && existing.image_2) {
				updates.image_2 = null;
				filesToDeleteAfterUpdate.push(existing.image_2);
			}

			if (i3 && typeof i3 !== 'string' && i3.size > 0) {
				const url = await uploadProductImage(i3);
				if (url) {
					updates.image_3 = url;
					uploadedUrls.push(url);
					if (existing.image_3) filesToDeleteAfterUpdate.push(existing.image_3);
				}
			} else if (remove3 && existing.image_3) {
				updates.image_3 = null;
				filesToDeleteAfterUpdate.push(existing.image_3);
			}
		} catch (err) {
			console.error('Upload error during product update:', err);
			await Promise.all(uploadedUrls.map((u) => deleteProductImageByUrl(u)));
			return new Response(JSON.stringify({ error: 'Erro ao fazer upload da imagem.' }), {
				status: 500,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		let { data, error } = await supabase
			.from('products')
			.update(updates)
			.eq('id', id)
			.select('*')
			.single();

		if (error && (error.code === 'PGRST204' || /column .* does not exist/i.test(error.message))) {
			const legacyUpdates = { ...updates };
			delete legacyUpdates.owner_type;
			delete legacyUpdates.origin_cep;
			delete legacyUpdates.allow_local_delivery;
			delete legacyUpdates.allow_national_shipping;
			delete legacyUpdates.weight_g;
			delete legacyUpdates.package_width_cm;
			delete legacyUpdates.package_height_cm;
			delete legacyUpdates.package_length_cm;

			const fallback = await supabase
				.from('products')
				.update(legacyUpdates)
				.eq('id', id)
				.select('*')
				.single();
			data = fallback.data;
			error = fallback.error;
		}

		if (error) {
			await Promise.all(uploadedUrls.map((u) => deleteProductImageByUrl(u)));
			return new Response(JSON.stringify({ error: 'Erro ao atualizar produto.' }), {
				status: 500,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		await Promise.all(filesToDeleteAfterUpdate.map((u) => deleteProductImageByUrl(u)));

		// Resync product in AbacatePay v2 when key fields change or when missing link
		const needsResync =
			!existing.abacatepay_product_id ||
			existing.title !== data.title ||
			existing.price !== data.price ||
			existing.category !== data.category ||
			(existing.description || null) !== (data.description || null) ||
			Boolean(updates.image_1);

		let finalProduct = data;
		let abacateSync = null;
		if (needsResync) {
			abacateSync = await syncCatalogProductToAbacatePay(data, {
				forceRecreate: Boolean(existing.abacatepay_product_id)
			});
			if (abacateSync.ok && abacateSync.abacateProductId) {
				const { data: synced } = await supabase
					.from('products')
					.update({ abacatepay_product_id: abacateSync.abacateProductId })
					.eq('id', data.id)
					.select('*')
					.single();
				if (synced) finalProduct = synced;
			} else if (abacateSync.action === 'error') {
				console.warn(`AbacatePay sync failed on update for #${data.id}:`, abacateSync.error);
			}
		}

		return new Response(JSON.stringify({ product: finalProduct, abacateSync }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		});
	} catch (err) {
		console.error('Unexpected error updating product:', err);
		return new Response(JSON.stringify({ error: 'Erro interno ao atualizar produto.' }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};

export const DELETE: APIRoute = async ({ params }) => {
	const id = params.id;
	if (!id) {
		return new Response(JSON.stringify({ error: 'ID do produto inválido.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

	try {
		const supabase = getSupabaseAdminClient();
		const { data: product } = await supabase
			.from('products')
			.select('image_1, image_2, image_3, abacatepay_product_id')
			.eq('id', id)
			.single();

		if (product) {
			await Promise.all([
				deleteProductImageByUrl(product.image_1),
				deleteProductImageByUrl(product.image_2),
				deleteProductImageByUrl(product.image_3),
				product.abacatepay_product_id
					? deleteAbacateProduct(product.abacatepay_product_id)
					: Promise.resolve(false)
			]);
		}

		const { error } = await supabase.from('products').delete().eq('id', id);
		if (error) {
			return new Response(JSON.stringify({ error: 'Erro ao deletar produto.' }), {
				status: 500,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		return new Response(JSON.stringify({ ok: true }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		});
	} catch (err) {
		console.error('Unexpected error deleting product:', err);
		return new Response(JSON.stringify({ error: 'Erro ao deletar produto.' }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};
