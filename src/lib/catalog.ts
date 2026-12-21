export interface Product {
	id: number;
	created_at?: string;
	title: string;
	price: string;
	image_1: string;
	image_2?: string | null;
	image_3?: string | null;
	buy_link: string;
	category: string;
	description?: string | null;
	size?: string | null;
	color?: string | null;
	width?: string | null;
	length_cm?: string | null;
	is_visible: boolean;
	position?: number | null;
	quantity?: number | null;
	origin_zip?: string | null;
	owner_type?: 'store' | 'partner' | null;
	partner_id?: string | null;
	origin_cep?: string | null;
	allow_local_delivery?: boolean | null;
	allow_national_shipping?: boolean | null;
	weight_g?: number | null;
	package_width_cm?: number | null;
	package_height_cm?: number | null;
	package_length_cm?: number | null;
	reserved_until?: string | null;
	reserved_by_order_id?: string | null;
	abacatepay_product_id?: string | null;
}

export interface GarimpoItem {
	id: number;
	title: string;
	price: string;
	category: string;
	size?: string | null;
	image_1: string;
	quantity: number;
	buy_link: string;
	qty: number;
}

export const CANONICAL_CATEGORIES = [
	'Peças novas',
	'Calçados novos',
	'Coisas de casa',
	'Bolsas crochet',
	'Peças masculinas',
	'Peças unissex',
	'Acessórios',
	'Bonés',
	'Croppeds',
	'Regatas',
	'Camisas',
	'Camisas sociais',
	'Calças',
	'Bermudas',
	'Shorts',
	'Calçados',
	'Importados',
	'Vestidos românticos',
	'Vestidos festa',
	'Casacos',
	'Academia',
	'Bolsas'
] as const;

export const SHIRT_SIZES = ['PP', 'P', 'M', 'G', 'GG', 'XGG'] as const;
export const SHOE_SIZES = [
	'33',
	'34',
	'35',
	'36',
	'37',
	'38',
	'39',
	'40',
	'41',
	'42',
	'43',
	'44'
] as const;

const EMOJI_STRIP_RE = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u200D\uFE0F]/gu;
export const CATEGORY_SEPARATOR = ' | ';

function sanitizeSingleCategory(raw?: string | null): string {
	if (!raw) return '';
	return raw
		.replace(/\|/g, ' ')
		.replace(EMOJI_STRIP_RE, '')
		.replace(/\s+/g, ' ')
		.trim();
}

export function normalizeCategoryKey(raw?: string | null): string {
	return sanitizeSingleCategory(raw)
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase();
}

/**
 * Splits a product's stored `category` text (single or ` | `-delimited) into
 * clean, deduplicated category labels preserving order.
 */
export function parseProductCategories(raw?: string | null): string[] {
	if (!raw) return [];
	const seen = new Set<string>();
	const result: string[] = [];
	for (const part of String(raw).split('|')) {
		const clean = sanitizeSingleCategory(part);
		const key = normalizeCategoryKey(clean);
		if (!clean || !key || key === 'todos' || seen.has(key)) continue;
		seen.add(key);
		result.push(clean);
	}
	return result;
}

export function serializeProductCategories(categories: readonly string[]): string {
	const seen = new Set<string>();
	const cleaned: string[] = [];
	for (const item of categories) {
		const clean = sanitizeSingleCategory(item);
		const key = normalizeCategoryKey(clean);
		if (!clean || !key || key === 'todos' || seen.has(key)) continue;
		seen.add(key);
		cleaned.push(clean);
	}
	return cleaned.join(CATEGORY_SEPARATOR);
}

export function getPrimaryCategory(raw?: string | null): string {
	return parseProductCategories(raw)[0] || 'Acervo';
}

/**
 * Strips emoji/flag Unicode sequences so UI labels remain pure typography
 * while still matching legacy DB records (e.g. "Importados 🇺🇸") and displaying
 * multiple categories cleanly separated by ` · `.
 */
export function getDisplayCategory(raw?: string | null): string {
	const list = parseProductCategories(raw);
	return list.length > 0 ? list.join(' · ') : 'Acervo';
}

export function matchesCategory(productCategory: string, activeCategory: string): boolean {
	if (!activeCategory || activeCategory === 'Todos') return true;
	const targetKey = normalizeCategoryKey(activeCategory);
	if (!targetKey || targetKey === 'todos') return true;
	return parseProductCategories(productCategory).some(
		(cat) => normalizeCategoryKey(cat) === targetKey
	);
}

export function sharesAnyCategory(catA?: string | null, catB?: string | null): boolean {
	const keysA = new Set(parseProductCategories(catA).map((c) => normalizeCategoryKey(c)));
	if (keysA.size === 0) return false;
	return parseProductCategories(catB).some((c) => keysA.has(normalizeCategoryKey(c)));
}

export function getAvailableCategories(products: Product[], managedCategories?: readonly string[]): string[] {
	const baseList =
		managedCategories && managedCategories.length > 0 ? managedCategories : CANONICAL_CATEGORIES;
	const seen = new Set<string>();
	const result: string[] = ['Todos'];

	for (const cat of baseList) {
		const clean = sanitizeSingleCategory(cat);
		const key = normalizeCategoryKey(clean);
		if (clean && !seen.has(key)) {
			seen.add(key);
			result.push(clean);
		}
	}

	for (const product of products) {
		for (const clean of parseProductCategories(product.category)) {
			const key = normalizeCategoryKey(clean);
			if (clean && !seen.has(key)) {
				seen.add(key);
				result.push(clean);
			}
		}
	}

	return result;
}

export function isShoeCategory(cat: string): boolean {
	return parseProductCategories(cat).some((c) => {
		const key = normalizeCategoryKey(c);
		return key === 'calcados' || key === 'calcados novos';
	});
}

export function getSizesForCategory(cat: string): string[] {
	return isShoeCategory(cat) ? [...SHOE_SIZES] : [...SHIRT_SIZES, 'Único'];
}

export function parsePrice(price: string | number | null | undefined): number {
	if (typeof price === 'number') return Number.isFinite(price) ? price : 0;
	if (!price) return 0;
	const raw = String(price).replace('R$', '').trim();
	// Handle Brazilian format "1.234,56" vs plain "49,90" vs "49.90"
	const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
	const val = parseFloat(normalized);
	return Number.isFinite(val) ? val : 0;
}

export function formatPrice(price: string | number | null | undefined): string {
	const val = parsePrice(price);
	if (val <= 0 && (price === null || price === undefined || String(price).trim() === '')) {
		return 'Consulte';
	}
	return `R$ ${val.toFixed(2).replace('.', ',')}`;
}

export function formatIndex(idx: number): string {
	return `${String(idx).padStart(2, '0')}.`;
}

export function isProductAvailable(
	product: Pick<Product, 'is_visible' | 'quantity' | 'reserved_until'>,
	nowMs = Date.now()
): boolean {
	if (!product.is_visible) return false;
	if (product.quantity !== null && product.quantity !== undefined && product.quantity <= 0) {
		return false;
	}
	if (product.reserved_until) {
		const untilMs = Date.parse(product.reserved_until);
		if (Number.isFinite(untilMs) && untilMs > nowMs) {
			return false;
		}
	}
	return true;
}

export function getProductImages(product: Pick<Product, 'image_1' | 'image_2' | 'image_3'>): string[] {
	return [product.image_1, product.image_2, product.image_3].filter(
		(img): img is string => typeof img === 'string' && img.trim().length > 0
	);
}

export function getOriginLabel(zip?: string | null): string {
	if (!zip) return 'Manaus, AM';
	if (zip.trim().startsWith('690')) return 'Manaus, AM';
	return `CEP ${zip.trim()}`;
}

export const DEFAULT_WHATSAPP_NUMBER =
	(typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_WHATSAPP_NUMBER) || '5592981496477';

export const STORE_LEGAL_INFO = {
	tradeName: 'A Garagem — Loja & Bazar',
	cnpj: '62.784.662/0001-57',
	cnpjDigits: '62784662000157',
	city: 'Manaus',
	state: 'AM',
	country: 'Brasil',
	postalCode: '69093-415',
	siteDomain: 'agaragem.online'
} as const;

export const BRAND_CHANNELS = {
	whatsappGroup: 'https://chat.whatsapp.com/GP31jGALSs31967zT0zDhN?mode=gi_t',
	whatsappChannel: 'https://whatsapp.com/channel/0029Vb7L9po4SpkP27x5W30V',
	whatsappSupport: 'https://wa.me/message/GOXILMMCQWXCN1',
	mapsLocation: 'https://maps.app.goo.gl/zBCuiBER2Yt8dAJUA?g_st=ic',
	instagram: 'https://www.instagram.com/agaragem_online/'
} as const;

export function extractWhatsAppNumber(buyLink?: string | null): string {
	if (!buyLink) return DEFAULT_WHATSAPP_NUMBER;
	const match = buyLink.match(/wa\.me\/(\d{10,15})/);
	if (match?.[1]) return match[1];
	const digits = buyLink.replace(/\D/g, '');
	if (digits.length >= 10 && digits.length <= 15) return digits;
	return DEFAULT_WHATSAPP_NUMBER;
}

export function buildSingleProductWhatsAppUrl(product: Product, productUrl: string): string {
	const phone = extractWhatsAppNumber(product.buy_link);
	const lines = [
		'Ola, A Garagem. Tenho interesse nesta peca do site:',
		`- ${product.title}`,
		`- Categoria: ${getDisplayCategory(product.category)}`
	];
	if (product.size) {
		lines.push(`- Tamanho: ${product.size}`);
	}
	lines.push(`- Valor: ${formatPrice(product.price)}`);
	lines.push(`- Link: ${productUrl}`);
	lines.push('Ainda esta disponivel?');

	return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildGarimpoListWhatsAppUrl(items: readonly GarimpoItem[], origin: string): string {
	const total = items.reduce((sum, item) => sum + parsePrice(item.price) * item.qty, 0);
	const cleanOrigin = origin.replace(/\/$/, '');

	const itemLines = items.map((item, idx) => {
		const num = formatIndex(idx + 1);
		const qtyPart = item.qty > 1 ? ` (x${item.qty})` : '';
		const sizePart = item.size ? ` | Tam. ${item.size}` : '';
		const itemPrice = formatPrice(parsePrice(item.price) * item.qty);
		const link = `${cleanOrigin}/peca/${item.id}`;
		return `${num} ${item.title}${qtyPart} — ${getDisplayCategory(item.category)}${sizePart} — ${itemPrice}\n   ${link}`;
	});

	const message = [
		'Ola, A Garagem. Gostaria de reservar estas pecas da minha Lista de Garimpo:',
		'',
		...itemLines,
		'',
		`Valor total estimado: ${formatPrice(total)}`,
		'Ainda estao disponiveis?'
	].join('\n');

	return `https://wa.me/${DEFAULT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function buildOutOfManausWhatsAppUrl(titles: string[], cep: string): string {
	const cleanCep = cep.replace(/\D/g, '');
	const formattedCep =
		cleanCep.length === 8 ? `${cleanCep.slice(0, 5)}-${cleanCep.slice(5, 8)}` : cep.trim();
	const itemsText =
		titles.length > 0 ? titles.map((t) => `- ${t}`).join('\n') : '- Peca(s) do acervo';
	const message = [
		'Ola, A Garagem. Gostaria de consultar envio para fora de Manaus:',
		itemsText,
		formattedCep ? `CEP de destino: ${formattedCep}` : ''
	]
		.filter(Boolean)
		.join('\n');
	return `https://wa.me/${DEFAULT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function buildOrderWhatsAppUrl(orderCode: string, totalCents: number): string {
	const totalFormatted = `R$ ${(totalCents / 100).toFixed(2).replace('.', ',')}`;
	const message = [
		`Ola, A Garagem. Tenho uma duvida sobre o pedido ${orderCode} (Total: ${totalFormatted}).`
	].join('\n');
	return `https://wa.me/${DEFAULT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
