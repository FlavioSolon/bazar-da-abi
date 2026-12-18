import crypto from 'node:crypto';
import { getEnv } from './env';

const ABACATEPAY_API_BASE = 'https://api.abacatepay.com/v2';

// Official AbacatePay public HMAC verification key documented in docs.abacatepay.com
const DEFAULT_ABACATEPAY_WEBHOOK_PUBLIC_KEY =
	't9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9';

interface AbacatePayEnvelope<T> {
	success: boolean;
	data: T | null;
	error: string | { message?: string } | null;
}

export interface AbacatePayCustomer {
	id: string;
	name?: string;
	email?: string;
	taxId?: string;
	cellphone?: string;
}

export interface AbacatePayProduct {
	id: string;
	externalId?: string;
	name: string;
	price: number;
}

export interface AbacatePayCheckout {
	id: string;
	externalId?: string | null;
	url: string;
	amount: number;
	status: string;
	devMode?: boolean;
}

export interface CheckoutCustomerInput {
	name: string;
	email: string;
	phone: string;
	taxId: string;
	cep: string;
	street: string;
	number: string;
	complement?: string | null;
	district: string;
	city: string;
	state: string;
}

export interface CheckoutLineInput {
	productId: number;
	title: string;
	priceCents: number;
	quantity: number;
	imageUrl?: string | null;
}

function getApiKey(): string {
	const key = getEnv('ABACATEPAY_API_KEY').trim();
	if (!key) {
		throw new Error('ABACATEPAY_API_KEY nao configurada no servidor.');
	}
	return key;
}

async function abacateRequest<T>(path: string, body: unknown): Promise<T> {
	const apiKey = getApiKey();
	const res = await fetch(`${ABACATEPAY_API_BASE}${path}`, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${apiKey}`,
			'Content-Type': 'application/json',
			Accept: 'application/json'
		},
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(12000)
	});

	let parsed: AbacatePayEnvelope<T> | null = null;
	const text = await res.text();
	try {
		parsed = text ? (JSON.parse(text) as AbacatePayEnvelope<T>) : null;
	} catch {
		parsed = null;
	}

	if (!res.ok || !parsed?.success || !parsed.data) {
		const errMsg =
			typeof parsed?.error === 'string'
				? parsed.error
				: parsed?.error?.message || `AbacatePay HTTP ${res.status}`;
		throw new Error(`AbacatePay (${path}): ${errMsg}`);
	}

	return parsed.data;
}

export async function upsertAbacateCustomer(
	customer: CheckoutCustomerInput
): Promise<AbacatePayCustomer> {
	return abacateRequest<AbacatePayCustomer>('/customers/create', {
		email: customer.email,
		name: customer.name,
		taxId: customer.taxId,
		cellphone: customer.phone,
		zipCode: customer.cep,
		address: {
			zipCode: customer.cep,
			street: customer.street,
			number: customer.number,
			neighborhood: customer.district,
			city: customer.city,
			state: customer.state,
			complement: customer.complement || undefined
		}
	});
}

export async function createAbacateProduct(params: {
	externalId: string;
	name: string;
	priceCents: number;
	description?: string;
	imageUrl?: string | null;
}): Promise<AbacatePayProduct> {
	const payload: Record<string, unknown> = {
		externalId: params.externalId.slice(0, 80),
		name: params.name.trim().slice(0, 120),
		price: Math.max(100, Math.round(params.priceCents)),
		currency: 'BRL'
	};

	if (params.description) {
		payload.description = params.description.trim().slice(0, 240);
	}
	if (params.imageUrl && /^https:\/\//i.test(params.imageUrl)) {
		payload.imageUrl = params.imageUrl;
	}

	return abacateRequest<AbacatePayProduct>('/products/create', payload);
}

export function getAllowedPaymentMethods(): Array<'PIX' | 'CARD'> {
	const cardFlag = getEnv('ABACATEPAY_ENABLE_CARD', 'false').trim().toLowerCase();
	// BOLETO is intentionally never allowed (incompatible with 15-min unique item reservation)
	return cardFlag === 'true' ? ['PIX', 'CARD'] : ['PIX'];
}

export async function createHostedCheckout(params: {
	orderId: string;
	orderCode: string;
	publicToken: string;
	items: CheckoutLineInput[];
	shippingMethod: string;
	shippingLabel: string;
	shippingAmountCents: number;
	customer: CheckoutCustomerInput;
	siteUrl: string;
}): Promise<AbacatePayCheckout> {
	const cleanSiteUrl = params.siteUrl.replace(/\/$/, '');
	const abacateCustomer = await upsertAbacateCustomer(params.customer);
	const uniqueOrderTag = `${params.orderCode}-${params.orderId.replace(/-/g, '').slice(0, 8)}`;

	const productPromises = params.items.map((item) =>
		createAbacateProduct({
			externalId: `${uniqueOrderTag}-p${item.productId}`,
			name: item.title,
			priceCents: item.priceCents,
			description: `Peca A Garagem (${params.orderCode})`,
			imageUrl: item.imageUrl
		}).then((created) => ({ id: created.id, quantity: item.quantity }))
	);

	if (params.shippingAmountCents > 0) {
		productPromises.push(
			createAbacateProduct({
				externalId: `${uniqueOrderTag}-frete`,
				name: params.shippingLabel,
				priceCents: params.shippingAmountCents,
				description: `Entrega local em Manaus (${params.orderCode})`
			}).then((created) => ({ id: created.id, quantity: 1 }))
		);
	}

	const checkoutItems = await Promise.all(productPromises);

	return abacateRequest<AbacatePayCheckout>('/checkouts/create', {
		items: checkoutItems,
		methods: getAllowedPaymentMethods(),
		customerId: abacateCustomer.id,
		externalId: params.orderId,
		returnUrl: `${cleanSiteUrl}/checkout?canceled=${encodeURIComponent(params.publicToken)}`,
		completionUrl: `${cleanSiteUrl}/pedido/${encodeURIComponent(params.publicToken)}`,
		metadata: {
			orderId: params.orderId,
			orderCode: params.orderCode,
			orderToken: params.publicToken,
			shippingMethod: params.shippingMethod
		}
	});
}

function timingSafeStringEqual(a: string, b: string): boolean {
	const bufA = Buffer.from(a, 'utf8');
	const bufB = Buffer.from(b, 'utf8');
	if (bufA.length !== bufB.length) return false;
	return crypto.timingSafeEqual(bufA, bufB);
}

const STANDARD_WEBHOOK_TOLERANCE_SECONDS = 300;

function decodeWebhookSecretBytes(secret: string): Buffer {
	const cleaned = secret.trim();
	const rawBase64 = cleaned.startsWith('whsec_') ? cleaned.slice(6) : cleaned;
	return Buffer.from(rawBase64, 'base64');
}

export function computeStandardWebhookSignature(
	webhookId: string,
	webhookTimestamp: string,
	rawBody: string,
	secret?: string
): string {
	const resolvedSecret = (secret ?? getEnv('ABACATEPAY_WEBHOOK_SECRET')).trim();
	const keyBytes = decodeWebhookSecretBytes(resolvedSecret);
	const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`;
	const digest = crypto.createHmac('sha256', keyBytes).update(signedContent, 'utf8').digest('base64');
	return `v1,${digest}`;
}

export function computeWebhookSignatureBase64(rawBody: string, publicKey?: string): string {
	const key = (publicKey || getEnv('ABACATEPAY_WEBHOOK_PUBLIC_KEY') || DEFAULT_ABACATEPAY_WEBHOOK_PUBLIC_KEY).trim();
	return crypto.createHmac('sha256', key).update(Buffer.from(rawBody, 'utf8')).digest('base64');
}

export function verifyAbacatePayWebhook(params: {
	rawBody: string;
	headers: Headers;
	url: URL;
}): { valid: boolean; reason?: string; mode?: 'standard' | 'legacy'; webhookId?: string | null } {
	const expectedSecret = getEnv('ABACATEPAY_WEBHOOK_SECRET').trim();
	if (!expectedSecret) {
		return { valid: false, reason: 'WEBHOOK_SECRET_NOT_CONFIGURED' };
	}

	const webhookId = (params.headers.get('webhook-id') || '').trim();
	const webhookTimestamp = (params.headers.get('webhook-timestamp') || '').trim();
	const webhookSignature = (params.headers.get('webhook-signature') || '').trim();

	// Standard Webhooks mode (required for AbacatePay 01/01/2027 cutover)
	if (webhookId && webhookTimestamp && webhookSignature) {
		if (!/^\d+$/.test(webhookTimestamp)) {
			return { valid: false, reason: 'INVALID_TIMESTAMP', mode: 'standard', webhookId };
		}
		const tsSec = Number(webhookTimestamp);
		const nowSec = Math.floor(Date.now() / 1000);
		if (!Number.isFinite(tsSec) || Math.abs(nowSec - tsSec) > STANDARD_WEBHOOK_TOLERANCE_SECONDS) {
			return { valid: false, reason: 'TIMESTAMP_OUT_OF_RANGE', mode: 'standard', webhookId };
		}

		const expectedV1 = computeStandardWebhookSignature(
			webhookId,
			webhookTimestamp,
			params.rawBody,
			expectedSecret
		);
		const candidates = webhookSignature
			.split(/\s+/)
			.map((token) => token.trim())
			.filter((token) => token.startsWith('v1,'));

		const matched = candidates.some((candidate) => timingSafeStringEqual(candidate, expectedV1));
		if (!matched) {
			return { valid: false, reason: 'STANDARD_SIGNATURE_MISMATCH', mode: 'standard', webhookId };
		}

		return { valid: true, mode: 'standard', webhookId };
	}

	// Legacy mode (valid until 31/12/2026)
	const receivedSecret = (
		params.headers.get('x-webhook-secret') ||
		params.url.searchParams.get('webhookSecret') ||
		''
	).trim();

	if (!receivedSecret || !timingSafeStringEqual(receivedSecret, expectedSecret)) {
		return { valid: false, reason: 'INVALID_SECRET', mode: 'legacy' };
	}

	const signatureHeader = (params.headers.get('x-webhook-signature') || '').trim();
	if (!signatureHeader) {
		return { valid: false, reason: 'MISSING_SIGNATURE', mode: 'legacy' };
	}

	const expectedSig = computeWebhookSignatureBase64(params.rawBody);
	if (!timingSafeStringEqual(signatureHeader, expectedSig)) {
		return { valid: false, reason: 'INVALID_SIGNATURE', mode: 'legacy' };
	}

	return { valid: true, mode: 'legacy', webhookId: webhookId || null };
}

export interface ParsedWebhookEvent {
	externalEventId: string;
	eventType: string;
	billingId: string | null;
	externalOrderId: string | null;
	orderTokenFromMeta: string | null;
	raw: Record<string, unknown>;
}

export function parseAbacatePayWebhookPayload(
	rawBody: string,
	preferredEventId?: string | null
): ParsedWebhookEvent | null {
	const parsed = JSON.parse(rawBody) as Record<string, unknown>;
	if (!parsed || typeof parsed !== 'object') return null;

	const eventType = typeof parsed.event === 'string' ? parsed.event.trim() : '';
	const data = (parsed.data && typeof parsed.data === 'object' ? parsed.data : {}) as Record<string, unknown>;
	const billingId =
		typeof data.id === 'string'
			? data.id
			: typeof (data.billing as Record<string, unknown> | undefined)?.id === 'string'
				? String((data.billing as Record<string, unknown>).id)
				: null;

	const metadata = (
		data.metadata && typeof data.metadata === 'object' ? data.metadata : {}
	) as Record<string, unknown>;

	const externalOrderId =
		typeof data.externalId === 'string'
			? data.externalId
			: typeof metadata.orderId === 'string'
				? metadata.orderId
				: null;

	const orderTokenFromMeta =
		typeof metadata.orderToken === 'string' ? metadata.orderToken : null;

	const headerEventId = preferredEventId?.trim() || '';
	const explicitEventId = typeof parsed.id === 'string' && parsed.id.trim() ? parsed.id.trim() : '';
	const fallbackDigest = crypto
		.createHash('sha256')
		.update(rawBody)
		.digest('hex')
		.slice(0, 24);
	const externalEventId =
		headerEventId ||
		explicitEventId ||
		`${eventType || 'unknown'}:${billingId || 'nobill'}:${fallbackDigest}`;

	if (!eventType) return null;

	return {
		externalEventId,
		eventType,
		billingId,
		externalOrderId,
		orderTokenFromMeta,
		raw: parsed
	};
}

export function classifyAbacateWebhookEvent(
	eventType: string
): 'paid' | 'refunded' | 'disputed' | 'expired' | 'canceled' | 'ignored' {
	const normalized = eventType.trim().toLowerCase();
	if (
		normalized === 'checkout.completed' ||
		normalized === 'transparent.completed' ||
		normalized === 'billing.paid'
	) {
		return 'paid';
	}
	if (
		normalized === 'checkout.disputed' ||
		normalized === 'checkout.lost' ||
		normalized === 'transparent.disputed' ||
		normalized === 'transparent.lost'
	) {
		return 'disputed';
	}
	if (
		normalized === 'checkout.refunded' ||
		normalized === 'transparent.refunded' ||
		normalized === 'billing.refunded'
	) {
		return 'refunded';
	}
	if (normalized === 'checkout.expired' || normalized === 'billing.expired') {
		return 'expired';
	}
	if (
		normalized === 'checkout.canceled' ||
		normalized === 'checkout.cancelled' ||
		normalized === 'billing.canceled' ||
		normalized === 'billing.cancelled' ||
		normalized === 'billing.failed'
	) {
		return 'canceled';
	}
	return 'ignored';
}
