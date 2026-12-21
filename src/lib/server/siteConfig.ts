import {
	getDisplayCategory,
	normalizeCategoryKey,
	parseProductCategories,
	serializeProductCategories
} from '../catalog';
import {
	buildDefaultCategories,
	DEFAULT_HOME_BANNER,
	slugifyCategoryId,
	type CategoryItem,
	type HomeBannerConfig
} from '../siteConfig';
import { getSupabaseAdminClient } from './supabase';

const CONFIG_BUCKET = 'agaragem';
const CATEGORIES_PATH = 'config/categories.json';
const BANNER_PATH = 'config/home-banner.json';

async function downloadJson<T>(path: string): Promise<T | null> {
	try {
		const supabase = getSupabaseAdminClient();
		const { data, error } = await supabase.storage.from(CONFIG_BUCKET).download(path);
		if (error || !data) return null;
		const text = await data.text();
		if (!text.trim()) return null;
		return JSON.parse(text) as T;
	} catch {
		return null;
	}
}

async function uploadJson(path: string, payload: unknown): Promise<void> {
	const supabase = getSupabaseAdminClient();
	const body = Buffer.from(JSON.stringify(payload, null, 2), 'utf8');
	const { error } = await supabase.storage.from(CONFIG_BUCKET).upload(path, body, {
		contentType: 'application/json',
		cacheControl: '0',
		upsert: true
	});
	if (error) {
		throw new Error(`Falha ao salvar configuração (${path}): ${error.message}`);
	}
}

function sanitizeCategories(raw: CategoryItem[]): CategoryItem[] {
	const seenKeys = new Set<string>();
	const seenIds = new Set<string>();
	const cleaned: CategoryItem[] = [];

	const sorted = [...raw].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
	for (const item of sorted) {
		const rawName = String(item?.name || '').replace(/\|/g, ' ');
		const cleanName = getDisplayCategory(rawName);
		if (!cleanName || (cleanName === 'Acervo' && !rawName.trim())) continue;
		const key = normalizeCategoryKey(cleanName);
		if (!key || key === 'todos' || seenKeys.has(key)) continue;
		seenKeys.add(key);

		let id = (item.id || slugifyCategoryId(cleanName)).trim();
		while (!id || seenIds.has(id)) {
			id = `${slugifyCategoryId(cleanName)}-${cleaned.length + 1}`;
		}
		seenIds.add(id);

		cleaned.push({
			id,
			name: cleanName,
			position: cleaned.length
		});
	}

	return cleaned;
}

export async function getCategories(): Promise<CategoryItem[]> {
	const stored = await downloadJson<CategoryItem[]>(CATEGORIES_PATH);
	if (!Array.isArray(stored) || stored.length === 0) {
		return buildDefaultCategories();
	}
	const sanitized = sanitizeCategories(stored);
	return sanitized.length > 0 ? sanitized : buildDefaultCategories();
}

export async function saveCategories(items: CategoryItem[]): Promise<CategoryItem[]> {
	const sanitized = sanitizeCategories(items);
	await uploadJson(CATEGORIES_PATH, sanitized);
	return sanitized;
}

export async function getCategoryProductCounts(
	categories: CategoryItem[]
): Promise<Record<string, number>> {
	const counts: Record<string, number> = {};
	for (const cat of categories) {
		counts[cat.id] = 0;
	}

	try {
		const supabase = getSupabaseAdminClient();
		const { data, error } = await supabase.from('products').select('id, category');
		if (error || !data) return counts;

		const keyToId = new Map<string, string>();
		for (const cat of categories) {
			keyToId.set(normalizeCategoryKey(cat.name), cat.id);
		}

		for (const row of data as Array<{ id: number; category: string }>) {
			for (const catName of parseProductCategories(row.category)) {
				const catId = keyToId.get(normalizeCategoryKey(catName));
				if (catId) {
					counts[catId] = (counts[catId] || 0) + 1;
				}
			}
		}
	} catch (err) {
		console.warn('Error counting products per category:', (err as Error).message);
	}

	return counts;
}

async function updateMatchingProductsCategory(
	fromCategoryName: string,
	toCategoryName: string
): Promise<number> {
	const targetKey = normalizeCategoryKey(fromCategoryName);
	const cleanReplacement = String(toCategoryName || '').replace(/\|/g, ' ').trim();
	if (!targetKey || !cleanReplacement || targetKey === normalizeCategoryKey(cleanReplacement)) return 0;

	const supabase = getSupabaseAdminClient();
	const { data, error } = await supabase.from('products').select('id, category');
	if (error || !data) {
		throw new Error(error?.message || 'Erro ao consultar produtos para atualizar categoria.');
	}

	const updates: Array<{ id: number; nextCategory: string }> = [];
	for (const row of data as Array<{ id: number; category: string }>) {
		const currentCats = parseProductCategories(row.category);
		const hasTarget = currentCats.some((c) => normalizeCategoryKey(c) === targetKey);
		if (!hasTarget) continue;

		const mapped = currentCats.map((c) =>
			normalizeCategoryKey(c) === targetKey ? cleanReplacement : c
		);
		const nextCategory = serializeProductCategories(mapped);
		if (nextCategory && nextCategory !== row.category) {
			updates.push({ id: row.id, nextCategory });
		}
	}

	if (updates.length === 0) return 0;

	const results = await Promise.all(
		updates.map((u) =>
			supabase.from('products').update({ category: u.nextCategory }).eq('id', u.id)
		)
	);
	const firstError = results.find((r) => r.error)?.error;
	if (firstError) {
		throw new Error(`Erro ao atualizar peças da categoria: ${firstError.message}`);
	}

	return updates.length;
}

export async function syncProductsCategoryRename(oldName: string, newName: string): Promise<number> {
	return updateMatchingProductsCategory(oldName, newName);
}

export async function reassignProductsFromCategory(
	oldName: string,
	targetCategory: string
): Promise<number> {
	return updateMatchingProductsCategory(oldName, targetCategory);
}

function normalizeBannerConfig(raw: Partial<HomeBannerConfig> | null): HomeBannerConfig {
	const tone =
		raw?.accentTone === 'burgundy' || raw?.accentTone === 'olive' || raw?.accentTone === 'obsidian'
			? raw.accentTone
			: DEFAULT_HOME_BANNER.accentTone;

	return {
		enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : DEFAULT_HOME_BANNER.enabled,
		eyebrow: typeof raw?.eyebrow === 'string' ? raw.eyebrow.trim() : DEFAULT_HOME_BANNER.eyebrow,
		title: typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim() : DEFAULT_HOME_BANNER.title,
		subtitle: typeof raw?.subtitle === 'string' ? raw.subtitle.trim() : DEFAULT_HOME_BANNER.subtitle,
		ctaLabel:
			typeof raw?.ctaLabel === 'string' && raw.ctaLabel.trim()
				? raw.ctaLabel.trim()
				: DEFAULT_HOME_BANNER.ctaLabel,
		ctaHref:
			typeof raw?.ctaHref === 'string' && raw.ctaHref.trim()
				? raw.ctaHref.trim()
				: DEFAULT_HOME_BANNER.ctaHref,
		secondaryCtaLabel:
			typeof raw?.secondaryCtaLabel === 'string'
				? raw.secondaryCtaLabel.trim()
				: DEFAULT_HOME_BANNER.secondaryCtaLabel,
		secondaryCtaHref:
			typeof raw?.secondaryCtaHref === 'string'
				? raw.secondaryCtaHref.trim()
				: DEFAULT_HOME_BANNER.secondaryCtaHref,
		mediaType: raw?.mediaType === 'image' || raw?.mediaType === 'video' ? raw.mediaType : DEFAULT_HOME_BANNER.mediaType,
		mediaUrl:
			typeof raw?.mediaUrl === 'string' && raw.mediaUrl.trim()
				? raw.mediaUrl.trim()
				: DEFAULT_HOME_BANNER.mediaUrl,
		posterUrl: typeof raw?.posterUrl === 'string' ? raw.posterUrl.trim() : DEFAULT_HOME_BANNER.posterUrl,
		secondaryImageUrl:
			typeof raw?.secondaryImageUrl === 'string'
				? raw.secondaryImageUrl.trim()
				: DEFAULT_HOME_BANNER.secondaryImageUrl,
		accentTone: tone,
		updatedAt: raw?.updatedAt
	};
}

export async function getHomeBanner(): Promise<HomeBannerConfig> {
	const stored = await downloadJson<Partial<HomeBannerConfig>>(BANNER_PATH);
	return normalizeBannerConfig(stored);
}

export async function saveHomeBanner(config: HomeBannerConfig): Promise<HomeBannerConfig> {
	const normalized: HomeBannerConfig = {
		...normalizeBannerConfig(config),
		updatedAt: new Date().toISOString()
	};
	await uploadJson(BANNER_PATH, normalized);
	return normalized;
}
