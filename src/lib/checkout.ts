export type OrderStatus =
	| 'pending_payment'
	| 'paid'
	| 'preparing'
	| 'shipped'
	| 'delivered'
	| 'expired'
	| 'canceled'
	| 'refunded';

export type OrderStatusTone = 'paid' | 'pending' | 'reserved' | 'error' | 'neutral';

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
	pending_payment: 'Aguardando pagamento',
	paid: 'Pagamento confirmado',
	preparing: 'Em separação',
	shipped: 'Saiu para entrega',
	delivered: 'Entregue',
	expired: 'Reserva expirada',
	canceled: 'Cancelado',
	refunded: 'Reembolsado'
};

export const ORDER_STATUS_TONE: Record<OrderStatus, OrderStatusTone> = {
	pending_payment: 'pending',
	paid: 'paid',
	preparing: 'paid',
	shipped: 'paid',
	delivered: 'paid',
	expired: 'neutral',
	canceled: 'error',
	refunded: 'error'
};

export interface StoreSettings {
	id: number;
	manausOnly: boolean;
	flatShippingManausCents: number;
	allowPickup: boolean;
	nationalShippingEnabled: boolean;
	splitEnabled: boolean;
	defaultOriginCep: string;
	reservationMinutes: number;
	updatedAt?: string;
}

export interface PublicStoreSettings {
	manausOnly: boolean;
	flatShippingManausCents: number;
	allowPickup: boolean;
	nationalShippingEnabled: boolean;
	splitEnabled: boolean;
	defaultOriginCep: string;
	reservationMinutes: number;
}

export const DEFAULT_STORE_SETTINGS: PublicStoreSettings = {
	manausOnly: true,
	flatShippingManausCents: 1500,
	allowPickup: false,
	nationalShippingEnabled: false,
	splitEnabled: false,
	defaultOriginCep: '69093415',
	reservationMinutes: 15
};

export interface ShippingOption {
	code: 'manaus_flat' | 'pickup' | 'national_quote';
	label: string;
	amountCents: number;
	estimatedLabel: string;
}

export interface ResolvedCepAddress {
	cep: string;
	street: string;
	district: string;
	city: string;
	state: string;
	source: 'viacep' | 'cep_range_fallback';
}

export interface ShippingQuoteResult {
	eligible: boolean;
	manausOnly: boolean;
	reason?:
		| 'INVALID_CEP'
		| 'EMPTY_ITEMS'
		| 'ITEMS_UNAVAILABLE'
		| 'OUT_OF_MANAUS_LAUNCH'
		| 'PRODUCT_LOCAL_DISABLED'
		| 'PRODUCT_NATIONAL_DISABLED'
		| 'NATIONAL_CARRIER_UNCONFIGURED';
	message?: string;
	whatsappUrl?: string;
	blockedItems?: Array<{ id: number; title: string }>;
	address: ResolvedCepAddress | null;
	options: ShippingOption[];
}

export interface PublicOrderItem {
	productId: number;
	title: string;
	priceCents: number;
	quantity: number;
	imageUrl: string | null;
}

export interface PublicOrderStatus {
	orderCode: string;
	status: OrderStatus;
	expiresAt: string;
	paidAt: string | null;
	subtotalCents: number;
	shippingAmountCents: number;
	totalCents: number;
	shippingMethod: string;
	shippingCity: string;
	shippingState: string;
	trackingCode: string | null;
	checkoutUrl: string | null;
	items: PublicOrderItem[];
}

export interface AdminOrderItem extends PublicOrderItem {
	originCep: string;
	ownerType: 'store' | 'partner';
}

export interface AdminOrder {
	id: string;
	orderCode: string;
	publicToken: string;
	status: OrderStatus;
	abacatepayBillingId: string | null;
	abacatepayCheckoutUrl: string | null;
	customerName: string;
	customerEmail: string;
	customerPhone: string;
	customerTaxIdMasked: string;
	shippingCep: string;
	shippingStreet: string;
	shippingNumber: string;
	shippingComplement: string | null;
	shippingDistrict: string;
	shippingCity: string;
	shippingState: string;
	shippingMethod: string;
	shippingAmountCents: number;
	trackingCode: string | null;
	subtotalCents: number;
	totalCents: number;
	conflictNote: string | null;
	expiresAt: string;
	paidAt: string | null;
	createdAt: string;
	updatedAt: string;
	items: AdminOrderItem[];
}

export function normalizeDigits(value?: string | null): string {
	return String(value || '').replace(/\D/g, '');
}

export function normalizeCep(value?: string | null): string {
	return normalizeDigits(value).slice(0, 8);
}

export function isValidCep(value?: string | null): boolean {
	return /^[0-9]{8}$/.test(normalizeDigits(value));
}

export function formatCep(value?: string | null): string {
	const digits = normalizeCep(value);
	if (digits.length <= 5) return digits;
	return `${digits.slice(0, 5)}-${digits.slice(5, 8)}`;
}

export function isManausCepRange(value?: string | null): boolean {
	const digits = normalizeCep(value);
	if (digits.length !== 8) return false;
	const num = Number(digits);
	return num >= 69000000 && num <= 69099999;
}

export function isManausLocation(city?: string | null, state?: string | null, cep?: string | null): boolean {
	const normCity = String(city || '')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.trim()
		.toLowerCase();
	const normState = String(state || '').trim().toUpperCase();
	if (normState === 'AM' && normCity === 'manaus') return true;
	if (!normCity && !normState && isManausCepRange(cep)) return true;
	return false;
}

export function normalizeCpf(value?: string | null): string {
	return normalizeDigits(value).slice(0, 11);
}

export function formatCpf(value?: string | null): string {
	const d = normalizeCpf(value);
	if (d.length <= 3) return d;
	if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
	if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
	return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9, 11)}`;
}

export function isValidCpf(value?: string | null): boolean {
	const cpf = normalizeDigits(value);
	if (cpf.length !== 11) return false;
	if (/^(\d)\1{10}$/.test(cpf)) return false;

	let sum = 0;
	for (let i = 0; i < 9; i++) {
		sum += Number(cpf[i]) * (10 - i);
	}
	let d1 = (sum * 10) % 11;
	if (d1 === 10) d1 = 0;
	if (d1 !== Number(cpf[9])) return false;

	sum = 0;
	for (let i = 0; i < 10; i++) {
		sum += Number(cpf[i]) * (11 - i);
	}
	let d2 = (sum * 10) % 11;
	if (d2 === 10) d2 = 0;
	return d2 === Number(cpf[10]);
}

export function normalizePhone(value?: string | null): string {
	const digits = normalizeDigits(value);
	if (digits.length > 11 && digits.startsWith('55')) {
		return digits.slice(2, 13);
	}
	return digits.slice(0, 11);
}

export function formatPhone(value?: string | null): string {
	const d = normalizePhone(value);
	if (d.length === 0) return '';
	if (d.length <= 2) return `(${d}`;
	if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
	if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
	return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7, 11)}`;
}

export function isValidBrPhone(value?: string | null): boolean {
	const d = normalizePhone(value);
	if (d.length !== 10 && d.length !== 11) return false;
	if (d.startsWith('0')) return false;
	if (d.length === 11 && d[2] !== '9') return false;
	return true;
}

export function parsePriceCents(price: string | number | null | undefined): number {
	if (typeof price === 'number') {
		return Number.isFinite(price) && price > 0 ? Math.round(price * 100) : 0;
	}
	if (!price) return 0;
	const raw = String(price).replace('R$', '').trim();
	const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
	const val = Number.parseFloat(normalized);
	return Number.isFinite(val) && val > 0 ? Math.round(val * 100) : 0;
}

export function formatCents(cents: number): string {
	const safe = Number.isFinite(cents) ? cents : 0;
	return `R$ ${(safe / 100).toFixed(2).replace('.', ',')}`;
}

export function maskCpfForAdmin(cpf?: string | null): string {
	const d = normalizeCpf(cpf);
	if (d.length !== 11) return '***.***.***-**';
	return `***.${d.slice(3, 6)}.***-${d.slice(9, 11)}`;
}

export function isProductReserved(
	product: { reserved_until?: string | null; quantity?: number | null; is_visible?: boolean },
	nowMs = Date.now()
): boolean {
	if (!product.is_visible) return false;
	if (product.quantity !== null && product.quantity !== undefined && product.quantity <= 0) {
		return false;
	}
	if (!product.reserved_until) return false;
	const untilMs = Date.parse(product.reserved_until);
	return Number.isFinite(untilMs) && untilMs > nowMs;
}

export function formatCountdown(isoDate?: string | null, nowMs = Date.now()): string {
	if (!isoDate) return '00:00';
	const targetMs = Date.parse(isoDate);
	if (!Number.isFinite(targetMs)) return '00:00';
	const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
	const mins = Math.floor(diffSec / 60);
	const secs = diffSec % 60;
	return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
