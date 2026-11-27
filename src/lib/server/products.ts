import type { Product } from '../catalog';
import { matchesCategory } from '../catalog';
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

		return { products: (data as Product[]) || [], error: null };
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
		return data as Product;
	} catch (err) {
		console.error('Error fetching product by id:', (err as Error).message);
		return null;
	}
}

export async function getRelatedProducts(product: Product, limit = 4): Promise<Product[]> {
	const { products } = await getPublicProducts();
	const others = products.filter((p) => p.id !== product.id);
	const sameCategory = others.filter((p) => matchesCategory(p.category, product.category));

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

		return { products: (data as Product[]) || [], error: null };
	} catch (err) {
		console.error('Supabase unreachable while fetching admin products:', (err as Error).message);
		return { products: [], error: (err as Error).message };
	}
}
