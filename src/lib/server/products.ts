import type { Product } from '../catalog';
import { sharesAnyCategory } from '../catalog';
import { getSupabaseAdminClient, getSupabaseClient } from './supabase';

export interface ProductQueryResult {
	products: Product[];
	error: string | null;
}

export async function getPublicProducts(): Promise<ProductQueryResult> {
	try {
		const supabase = getSupabaseClient();
		let { data, error } = await supabase
			.from('products')
			.select('*')
			.eq('is_visible', true)
			.order('position', { ascending: true, nullsFirst: false })
			.order('created_at', { ascending: false });

		if (error) {
			const fallback = await supabase
				.from('products')
				.select('*')
				.eq('is_visible', true)
				.order('created_at', { ascending: false });
			data = fallback.data;
			error = fallback.error;
		}

		if (error) {
			console.error('Error fetching public products:', error.message);
			return { products: [], error: error.message };
		}

		const cleaned = ((data as Product[]) || []).map((p) => ({
			...p,
			reserved_by_order_id: null,
			abacatepay_product_id: null,
			partner_id: null
		}));
		return { products: cleaned, error: null };
	} catch (err) {
		console.error('Supabase unreachable while fetching public products:', (err as Error).message);
		return { products: [], error: (err as Error).message };
	}
}

export async function getProductById(id: string | number): Promise<Product | null> {
	try {
		const supabase = getSupabaseClient();
		const { data, error } = await supabase
			.from('products')
			.select('*')
			.eq('id', id)
			.single();

		if (error || !data) return null;
		return {
			...(data as Product),
			reserved_by_order_id: null,
			abacatepay_product_id: null,
			partner_id: null
		};
	} catch (err) {
		console.error('Error fetching product by id:', (err as Error).message);
		return null;
	}
}

export async function getRelatedProducts(product: Product, limit = 4): Promise<Product[]> {
	const { products } = await getPublicProducts();
	const others = products.filter((p) => p.id !== product.id);
	const sameCategory = others.filter((p) => sharesAnyCategory(p.category, product.category));

	if (sameCategory.length >= limit) {
		return sameCategory.slice(0, limit);
	}

	const pickedIds = new Set(sameCategory.map((p) => p.id));
	const extras = others.filter((p) => !pickedIds.has(p.id)).slice(0, limit - sameCategory.length);
	return [...sameCategory, ...extras];
}

export async function getAllAdminProducts(): Promise<ProductQueryResult> {
	try {
		const supabase = getSupabaseAdminClient();
		let { data, error } = await supabase
			.from('products')
			.select('*')
			.order('position', { ascending: true, nullsFirst: false })
			.order('id', { ascending: false });

		if (error) {
			const fallback = await supabase
				.from('products')
				.select('*')
				.order('id', { ascending: false });
			data = fallback.data;
			error = fallback.error;
		}

		if (error) {
			console.error('Error fetching admin products:', error.message);
			return { products: [], error: error.message };
		}

		const cleaned = ((data as Product[]) || []).map((p) => ({
			...p,
			reserved_by_order_id: null,
			abacatepay_product_id: null,
			partner_id: null
		}));
		return { products: cleaned, error: null };
	} catch (err) {
		console.error('Supabase unreachable while fetching admin products:', (err as Error).message);
		return { products: [], error: (err as Error).message };
	}
}

export async function getProductsByIds(ids: number[]): Promise<Product[]> {
	const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isInteger(id) && id > 0)));
	if (uniqueIds.length === 0) return [];

	try {
		const supabase = getSupabaseAdminClient();
		const { data, error } = await supabase
			.from('products')
			.select('*')
			.in('id', uniqueIds);

		if (error || !data) {
			if (error) console.error('Error fetching products by ids:', error.message);
			return [];
		}

		const byId = new Map<number, Product>();
		for (const row of data as Product[]) {
			byId.set(row.id, row);
		}
		return uniqueIds.map((id) => byId.get(id)).filter((p): p is Product => Boolean(p));
	} catch (err) {
		console.error('Supabase unreachable while fetching products by ids:', (err as Error).message);
		return [];
	}
}
