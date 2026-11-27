import type { APIRoute } from 'astro';
import { getAllAdminProducts } from '../../../../lib/server/products';
import { getSupabaseAdminClient } from '../../../../lib/server/supabase';
import { deleteProductImageByUrl, uploadProductImage } from '../../../../lib/server/storage';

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
		const formData = await request.formData();
		const title = formData.get('title')?.toString().trim() || '';
		const price = formData.get('price')?.toString().trim() || '';
		const buy_link = formData.get('buy_link')?.toString().trim() || '';
		const category = formData.get('category')?.toString().trim() || '';
		const description = formData.get('description')?.toString().trim() || null;
		const size = formData.get('size')?.toString().trim() || null;
		const color = formData.get('color')?.toString().trim() || null;
		const width = formData.get('width')?.toString().trim() || null;
		const length_cm = formData.get('length_cm')?.toString().trim() || null;
		const quantityRaw = parseInt(formData.get('quantity')?.toString() || '1', 10);
		const quantity = Number.isFinite(quantityRaw) && quantityRaw >= 0 ? quantityRaw : 1;
		const origin_zip = formData.get('origin_zip')?.toString().trim() || '69000-000';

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
		const { data, error } = await supabase
			.from('products')
			.insert([
				{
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
				}
			])
			.select('*')
			.single();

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

		return new Response(JSON.stringify({ product: data }), {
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
