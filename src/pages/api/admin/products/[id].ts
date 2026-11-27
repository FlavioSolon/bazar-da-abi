import type { APIRoute } from 'astro';
import { getSupabaseAdminClient } from '../../../../lib/server/supabase';
import { deleteProductImageByUrl, uploadProductImage } from '../../../../lib/server/storage';

export const PUT: APIRoute = async ({ params, request }) => {
	const id = params.id;
	if (!id) {
		return new Response(JSON.stringify({ error: 'ID do produto inválido.' }), {
			status: 400,
			headers: { 'Content-Type': 'application/json' }
		});
	}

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

		if (!title || !price || !buy_link || !category) {
			return new Response(
				JSON.stringify({ error: 'Por favor, preencha todos os campos obrigatórios.' }),
				{ status: 400, headers: { 'Content-Type': 'application/json' } }
			);
		}

		const supabase = getSupabaseAdminClient();
		const { data: existing } = await supabase
			.from('products')
			.select('image_1, image_2, image_3')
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
			origin_zip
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

		const { data, error } = await supabase
			.from('products')
			.update(updates)
			.eq('id', id)
			.select('*')
			.single();

		if (error) {
			await Promise.all(uploadedUrls.map((u) => deleteProductImageByUrl(u)));
			return new Response(JSON.stringify({ error: 'Erro ao atualizar produto.' }), {
				status: 500,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		await Promise.all(filesToDeleteAfterUpdate.map((u) => deleteProductImageByUrl(u)));

		return new Response(JSON.stringify({ product: data }), {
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
			.select('image_1, image_2, image_3')
			.eq('id', id)
			.single();

		if (product) {
			await Promise.all([
				deleteProductImageByUrl(product.image_1),
				deleteProductImageByUrl(product.image_2),
				deleteProductImageByUrl(product.image_3)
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
