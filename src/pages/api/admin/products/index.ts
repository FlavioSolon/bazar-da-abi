import type { APIRoute } from 'astro';
import { parseProductCategories, serializeProductCategories } from '../../../../lib/catalog';
import { formatCep, isValidCep, normalizeCep } from '../../../../lib/checkout';
import { syncCatalogProductToAbacatePay } from '../../../../lib/server/abacatepay';
import { getAllAdminProducts } from '../../../../lib/server/products';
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

export const GET: APIRoute = async () => {
	const { products, error } = await getAllAdminProducts();
	if (error) {
		return new Response(JSON.stringify({ products: [], error }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
	return new Response(JSON.stringify({ products }), {
		status: 200,
		headers: { 'Content-Type': 'application/json' }
	});
};

export const POST: APIRoute = async ({ request }) => {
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

		const image1File = formData.get('image_1') as File | null;
		const image2File = formData.get('image_2') as File | null;
		const image3File = formData.get('image_3') as File | null;

		if (!title || !price || !buy_link || !category || !image1File || image1File.size === 0) {
			return new Response(
				JSON.stringify({ error: 'Por favor, preencha todos os campos obrigatórios.' }),
				{ status: 400, headers: { 'Content-Type': 'application/json' } }
			);
		}

		let image_1: string | null = null;
		let image_2: string | null = null;
		let image_3: string | null = null;

		try {
			image_1 = await uploadProductImage(image1File);
			image_2 = await uploadProductImage(image2File);
			image_3 = await uploadProductImage(image3File);
		} catch (uploadErr) {
			console.error('Upload failed during product create:', uploadErr);
			await Promise.all([
				deleteProductImageByUrl(image_1),
				deleteProductImageByUrl(image_2),
				deleteProductImageByUrl(image_3)
			]);
			return new Response(JSON.stringify({ error: 'Erro ao fazer upload da imagem.' }), {
				status: 500,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const supabase = getSupabaseAdminClient();
		const baseRow = {
			title,
			price,
			image_1,
			image_2,
			image_3,
			buy_link,
			category,
			description,
			size,
			color,
			width,
			length_cm,
			quantity,
			origin_zip,
			is_visible: true
		};

		let { data, error } = await supabase
			.from('products')
			.insert([
				{
					...baseRow,
					owner_type: 'store',
					origin_cep,
					allow_local_delivery,
					allow_national_shipping,
					weight_g,
					package_width_cm,
					package_height_cm,
					package_length_cm
				}
			])
			.select('*')
			.single();

		// Graceful fallback if new shipping columns haven't been migrated yet
		if (error && (error.code === 'PGRST204' || /column .* does not exist/i.test(error.message))) {
			const fallback = await supabase
				.from('products')
				.insert([baseRow])
				.select('*')
				.single();
			data = fallback.data;
			error = fallback.error;
		}

		if (error) {
			console.error('Error creating product:', error);
			await Promise.all([
				deleteProductImageByUrl(image_1),
				deleteProductImageByUrl(image_2),
				deleteProductImageByUrl(image_3)
			]);

			const msg =
				error.code === 'PGRST204'
					? 'Erro de Tabela Desatualizada. Rode o setup_db.sql no Supabase novamente para atualizar.'
					: 'Erro ao criar produto. Tente novamente.';
			return new Response(JSON.stringify({ error: msg }), {
				status: 500,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		// Mirror newly created product into AbacatePay v2 catalog (best-effort, non-blocking)
		const abacateSync = await syncCatalogProductToAbacatePay(data);
		let finalProduct = data;
		if (abacateSync.ok && abacateSync.abacateProductId) {
			const { data: updated } = await supabase
				.from('products')
				.update({ abacatepay_product_id: abacateSync.abacateProductId })
				.eq('id', data.id)
				.select('*')
				.single();
			if (updated) finalProduct = updated;
		} else if (abacateSync.action === 'error') {
			console.warn(`AbacatePay sync failed on create for #${data.id}:`, abacateSync.error);
		}

		return new Response(JSON.stringify({ product: finalProduct, abacateSync }), {
			status: 201,
			headers: { 'Content-Type': 'application/json' }
		});
	} catch (err) {
		console.error('Unexpected error creating product:', err);
		return new Response(JSON.stringify({ error: 'Erro interno ao criar produto.' }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};
