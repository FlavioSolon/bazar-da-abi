import crypto from 'node:crypto';
import { getDisplayCategory } from '../catalog';
import {
	maskCpfForAdmin,
	normalizeCep,
	normalizeCpf,
	normalizePhone,
	parsePriceCents,
	type AdminOrder,
	type OrderStatus,
	type PublicOrderStatus
} from '../checkout';
import {
	classifyAbacateWebhookEvent,
	createHostedCheckout,
	parseAbacatePayWebhookPayload
} from './abacatepay';
import { getEnv } from './env';
import { getProductsByIds } from './products';
import { quoteShipping } from './shipping';
import { getStoreSettings } from './storeSettings';
import { getSupabaseAdminClient } from './supabase';

export interface CreateCheckoutPayload {
	productIds: number[];
	customer: {
		name: string;
		email: string;
		phone: string;
		taxId: string;
	};
	address: {
		cep: string;
		street: string;
		number: string;
		complement?: string;
		district: string;
		city: string;
		state: string;
	};
	shippingMethod: 'manaus_flat' | 'pickup' | 'national_quote';
	acceptedTerms: boolean;
}

export class CheckoutConflictError extends Error {
	readonly unavailableIds: number[];
	constructor(message: string, unavailableIds: number[]) {
		super(message);
		this.name = 'CheckoutConflictError';
		this.unavailableIds = unavailableIds;
	}
}

export class CheckoutValidationError extends Error {
	readonly code: string;
	readonly status: number;
	constructor(message: string, code = 'VALIDATION_ERROR', status = 400) {
		super(message);
		this.name = 'CheckoutValidationError';
		this.code = code;
		this.status = status;
	}
}

export class CheckoutGatewayError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'CheckoutGatewayError';
	}
}

export async function releaseExpiredReservations(): Promise<{
	releasedProducts: number;
	expiredOrders: number;
}> {
	try {
		const supabase = getSupabaseAdminClient();
		const { data, error } = await supabase.rpc('release_expired_reservations');
		if (error || !data || typeof data !== 'object') {
			return { releasedProducts: 0, expiredOrders: 0 };
		}
		const rec = data as Record<string, unknown>;
		return {
			releasedProducts: Number(rec.released_products || 0),
			expiredOrders: Number(rec.expired_orders || 0)
		};
	} catch {
		return { releasedProducts: 0, expiredOrders: 0 };
	}
}

export async function createOrderAndCheckout(input: CreateCheckoutPayload): Promise<{
	orderCode: string;
	orderToken: string;
	checkoutUrl: string;
	expiresAt: string;
	subtotalCents: number;
	shippingAmountCents: number;
	totalCents: number;
}> {
	const uniqueIds = Array.from(
		new Set(input.productIds.filter((id) => Number.isInteger(id) && id > 0))
	);
	if (uniqueIds.length === 0) {
		throw new CheckoutValidationError('Selecione pelo menos uma peca para finalizar a compra.');
	}

	await releaseExpiredReservations();

	const settings = await getStoreSettings();
	const quote = await quoteShipping({
		productIds: uniqueIds,
		destinationCep: input.address.cep
	});

	if (!quote.eligible || !quote.address) {
		if (quote.reason === 'ITEMS_UNAVAILABLE') {
			throw new CheckoutConflictError(
				quote.message || 'Uma ou mais pecas ficaram indisponiveis.',
				(quote.blockedItems || []).map((b) => b.id)
			);
		}
		throw new CheckoutValidationError(
			quote.message || 'Endereco nao elegivel para compra online.',
			quote.reason || 'SHIPPING_INELIGIBLE',
			422
		);
	}

	const selectedOption = quote.options.find((opt) => opt.code === input.shippingMethod);
	if (!selectedOption) {
		throw new CheckoutValidationError('Opcao de entrega selecionada nao esta disponivel para este CEP.');
	}

	const products = await getProductsByIds(uniqueIds);
	if (products.length !== uniqueIds.length) {
		const foundSet = new Set(products.map((p) => p.id));
		const missing = uniqueIds.filter((id) => !foundSet.has(id));
		throw new CheckoutConflictError('Peca(s) nao encontrada(s) no acervo.', missing);
	}

	// Standby guard: refuse partner products while split is disabled
	if (!settings.splitEnabled) {
		const partnerItems = products.filter((p) => p.owner_type === 'partner');
		if (partnerItems.length > 0) {
			throw new CheckoutValidationError(
				'Produtos de parceiros estao temporariamente em standby no lancamento.',
				'PARTNER_STANDBY',
				422
			);
		}
	}

	const lineItems = products.map((p) => {
		const priceCents = parsePriceCents(p.price);
		if (priceCents < 100) {
			throw new CheckoutValidationError(
				`Valor invalido para checkout online na peca "${p.title}". Fale pelo WhatsApp.`
			);
		}
		const originCep = normalizeCep(p.origin_cep || p.origin_zip) || settings.defaultOriginCep;
		return {
			product: p,
			priceCents,
			quantity: 1,
			originCep: /^[0-9]{8}$/.test(originCep) ? originCep : settings.defaultOriginCep
		};
	});

	const subtotalCents = lineItems.reduce((sum, item) => sum + item.priceCents * item.quantity, 0);
	const shippingAmountCents = selectedOption.amountCents;
	const totalCents = subtotalCents + shippingAmountCents;

	const supabase = getSupabaseAdminClient();
	const { data: orderCodeData, error: codeErr } = await supabase.rpc('next_order_code');
	if (codeErr || typeof orderCodeData !== 'string') {
		throw new Error(`Falha ao gerar codigo do pedido: ${codeErr?.message || 'migration pendente'}`);
	}

	const orderId = crypto.randomUUID();
	const orderCode = orderCodeData;
	const publicToken = crypto.randomBytes(24).toString('base64url');
	const expiresAt = new Date(Date.now() + settings.reservationMinutes * 60_000).toISOString();
	const cleanCep = normalizeCep(input.address.cep);

	const { error: orderInsertErr } = await supabase.from('orders').insert({
		id: orderId,
		order_code: orderCode,
		public_token: publicToken,
		status: 'pending_payment',
		payment_provider: 'abacatepay',
		customer_name: input.customer.name.trim(),
		customer_email: input.customer.email.trim().toLowerCase(),
		customer_phone: normalizePhone(input.customer.phone),
		customer_tax_id: normalizeCpf(input.customer.taxId),
		shipping_cep: cleanCep,
		shipping_street: (input.address.street || quote.address.street || 'Nao informado').trim(),
		shipping_number: input.address.number.trim(),
		shipping_complement: input.address.complement?.trim() || null,
		shipping_district: (input.address.district || quote.address.district || 'Manaus').trim(),
		shipping_city: quote.address.city,
		shipping_state: quote.address.state,
		shipping_method: selectedOption.code,
		shipping_amount_cents: shippingAmountCents,
		subtotal_cents: subtotalCents,
		total_cents: totalCents,
		dev_fee_cents: 0,
		split_snapshot: null,
		expires_at: expiresAt
	});

	if (orderInsertErr) {
		throw new Error(`Erro ao registrar pedido: ${orderInsertErr.message}`);
	}

	const { error: itemsInsertErr } = await supabase.from('order_items').insert(
		lineItems.map((item) => ({
			order_id: orderId,
			product_id: item.product.id,
			quantity: item.quantity,
			title_snapshot: item.product.title,
			price_cents_snapshot: item.priceCents,
			origin_cep_snapshot: item.originCep,
			owner_type_snapshot: item.product.owner_type === 'partner' ? 'partner' : 'store',
			partner_id_snapshot: item.product.partner_id || null,
			allow_local_snapshot: item.product.allow_local_delivery !== false,
			allow_national_snapshot: item.product.allow_national_shipping === true,
			image_url_snapshot: item.product.image_1 || null
		}))
	);

	if (itemsInsertErr) {
		await supabase.from('orders').delete().eq('id', orderId);
		throw new Error(`Erro ao gravar itens do pedido: ${itemsInsertErr.message}`);
	}

	// Atomic lock across all items in Postgres
	const { data: reserveRes, error: reserveErr } = await supabase.rpc('reserve_products_for_order', {
		p_product_ids: uniqueIds,
		p_order_id: orderId,
		p_expires_at: expiresAt
	});

	if (reserveErr) {
		await supabase.from('orders').delete().eq('id', orderId);
		throw new Error(`Falha ao reservar pecas: ${reserveErr.message}`);
	}

	const reserveObj = (reserveRes || {}) as { ok?: boolean; unavailable_ids?: number[] };
	if (!reserveObj.ok) {
		await supabase.from('orders').delete().eq('id', orderId);
		const conflictIds = Array.isArray(reserveObj.unavailable_ids)
			? reserveObj.unavailable_ids.map(Number)
			: uniqueIds;
		throw new CheckoutConflictError(
			'Uma ou mais pecas acabaram de ser reservadas ou vendidas para outro comprador.',
			conflictIds
		);
	}

	// Create hosted AbacatePay v2 checkout; strictly rollback reservation if gateway fails
	try {
		const siteUrl = getEnv('PUBLIC_SITE_URL', 'https://agaragem.online');
		const checkout = await createHostedCheckout({
			orderId,
			orderCode,
			publicToken,
			items: lineItems.map((item) => ({
				productId: item.product.id,
				title: `${item.product.title} (${getDisplayCategory(item.product.category)})`,
				priceCents: item.priceCents,
				quantity: item.quantity,
				imageUrl: item.product.image_1,
				abacatepayProductId: item.product.abacatepay_product_id || null
			})),
			shippingMethod: selectedOption.code,
			shippingLabel: selectedOption.label,
			shippingAmountCents,
			customer: {
				name: input.customer.name.trim(),
				email: input.customer.email.trim().toLowerCase(),
				phone: normalizePhone(input.customer.phone),
				taxId: normalizeCpf(input.customer.taxId),
				cep: cleanCep,
				street: (input.address.street || quote.address.street || 'Manaus').trim(),
				number: input.address.number.trim(),
				complement: input.address.complement?.trim() || null,
				district: (input.address.district || quote.address.district || 'Manaus').trim(),
				city: quote.address.city,
				state: quote.address.state
			},
			siteUrl
		});

		await supabase
			.from('orders')
			.update({
				abacatepay_billing_id: checkout.id,
				abacatepay_checkout_url: checkout.url,
				updated_at: new Date().toISOString()
			})
			.eq('id', orderId);

		return {
			orderCode,
			orderToken: publicToken,
			checkoutUrl: checkout.url,
			expiresAt,
			subtotalCents,
			shippingAmountCents,
			totalCents
		};
	} catch (gatewayErr) {
		console.error('AbacatePay checkout error, rolling back reservation:', gatewayErr);
		await supabase.rpc('cancel_or_expire_order', {
			p_order_id: orderId,
			p_next_status: 'canceled'
		});
		throw new CheckoutGatewayError(
			'Nao foi possivel iniciar o pagamento na AbacatePay neste momento. As pecas continuam livres; tente novamente.'
		);
	}
}

export async function getPublicOrderStatus(token: string): Promise<PublicOrderStatus | null> {
	if (!token || token.length < 12) return null;
	const supabase = getSupabaseAdminClient();

	const { data: order, error } = await supabase
		.from('orders')
		.select(
			'id, order_code, status, expires_at, paid_at, subtotal_cents, shipping_amount_cents, total_cents, shipping_method, shipping_city, shipping_state, tracking_code, abacatepay_checkout_url'
		)
		.eq('public_token', token)
		.maybeSingle();

	if (error || !order) return null;

	let currentStatus = order.status as OrderStatus;
	if (currentStatus === 'pending_payment' && Date.parse(order.expires_at) <= Date.now() - 120_000) {
		await releaseExpiredReservations();
		const { data: refreshed } = await supabase
			.from('orders')
			.select('status')
			.eq('id', order.id)
			.maybeSingle();
		if (refreshed?.status) {
			currentStatus = refreshed.status as OrderStatus;
		}
	}

	const { data: items } = await supabase
		.from('order_items')
		.select('product_id, title_snapshot, price_cents_snapshot, quantity, image_url_snapshot')
		.eq('order_id', order.id);

	return {
		orderCode: order.order_code,
		status: currentStatus,
		expiresAt: order.expires_at,
		paidAt: order.paid_at,
		subtotalCents: order.subtotal_cents,
		shippingAmountCents: order.shipping_amount_cents,
		totalCents: order.total_cents,
		shippingMethod: order.shipping_method,
		shippingCity: order.shipping_city,
		shippingState: order.shipping_state,
		trackingCode: order.tracking_code,
		checkoutUrl: currentStatus === 'pending_payment' ? order.abacatepay_checkout_url : null,
		items: (items || []).map((row) => ({
			productId: Number(row.product_id),
			title: row.title_snapshot,
			priceCents: row.price_cents_snapshot,
			quantity: row.quantity,
			imageUrl: row.image_url_snapshot || null
		}))
	};
}

export async function processAbacatePayWebhook(
	rawBody: string,
	preferredEventId?: string | null
): Promise<{
	duplicate: boolean;
	outcome: 'processed' | 'ignored';
	orderId?: string | null;
}> {
	const parsed = parseAbacatePayWebhookPayload(rawBody, preferredEventId);
	if (!parsed) {
		throw new CheckoutValidationError('Payload de webhook invalido.', 'INVALID_WEBHOOK_PAYLOAD', 400);
	}

	const supabase = getSupabaseAdminClient();

	// Idempotent insert by unique external_event_id
	const { error: insertErr } = await supabase.from('webhook_events').insert({
		provider: 'abacatepay',
		external_event_id: parsed.externalEventId,
		event_type: parsed.eventType,
		payload: parsed.raw,
		status: 'ignored'
	});

	if (insertErr) {
		if (insertErr.code === '23505') {
			return { duplicate: true, outcome: 'ignored' };
		}
		throw new Error(`Erro ao registrar webhook_events: ${insertErr.message}`);
	}

	try {
		const action = classifyAbacateWebhookEvent(parsed.eventType);
		let orderId: string | null = null;

		if (parsed.externalOrderId) {
			const { data: byId } = await supabase
				.from('orders')
				.select('id')
				.eq('id', parsed.externalOrderId)
				.maybeSingle();
			if (byId?.id) orderId = byId.id;
		}

		if (!orderId && parsed.billingId) {
			const { data: byBilling } = await supabase
				.from('orders')
				.select('id')
				.eq('abacatepay_billing_id', parsed.billingId)
				.maybeSingle();
			if (byBilling?.id) orderId = byBilling.id;
		}

		if (!orderId && parsed.orderTokenFromMeta) {
			const { data: byToken } = await supabase
				.from('orders')
				.select('id')
				.eq('public_token', parsed.orderTokenFromMeta)
				.maybeSingle();
			if (byToken?.id) orderId = byToken.id;
		}

		if (!orderId || action === 'ignored') {
			await supabase
				.from('webhook_events')
				.update({
					status: 'ignored',
					error_message: !orderId ? 'Pedido nao localizado para este evento.' : null,
					processed_at: new Date().toISOString()
				})
				.eq('external_event_id', parsed.externalEventId);
			return { duplicate: false, outcome: 'ignored', orderId };
		}

		if (action === 'paid') {
			const { data: completeRes, error: completeErr } = await supabase.rpc('complete_order_payment', {
				p_order_id: orderId,
				p_billing_id: parsed.billingId
			});
			if (completeErr) throw new Error(completeErr.message);

			const conflictNote =
				completeRes && typeof completeRes === 'object'
					? ((completeRes as Record<string, unknown>).conflict_note as string | undefined) || null
					: null;

			await supabase
				.from('webhook_events')
				.update({
					status: 'processed',
					error_message: conflictNote,
					processed_at: new Date().toISOString()
				})
				.eq('external_event_id', parsed.externalEventId);

			return { duplicate: false, outcome: 'processed', orderId };
		}

		if (action === 'expired' || action === 'canceled') {
			const { error: cancelErr } = await supabase.rpc('cancel_or_expire_order', {
				p_order_id: orderId,
				p_next_status: action
			});
			if (cancelErr) throw new Error(cancelErr.message);

			await supabase
				.from('webhook_events')
				.update({
					status: 'processed',
					processed_at: new Date().toISOString()
				})
				.eq('external_event_id', parsed.externalEventId);

			return { duplicate: false, outcome: 'processed', orderId };
		}

		if (action === 'disputed') {
			// Preserve existing order status (e.g. paid) and never auto-relist unique pieces
			const { data: existingOrder } = await supabase
				.from('orders')
				.select('conflict_note')
				.eq('id', orderId)
				.maybeSingle();

			const disputeNote = `DISPUTA/PERDA ABACATEPAY (${parsed.eventType}): conferir imediatamente no painel da AbacatePay.`;
			const nextConflictNote = existingOrder?.conflict_note
				? existingOrder.conflict_note.includes(parsed.eventType)
					? existingOrder.conflict_note
					: `${existingOrder.conflict_note} | ${disputeNote}`
				: disputeNote;

			const { error: disputeErr } = await supabase
				.from('orders')
				.update({
					conflict_note: nextConflictNote,
					updated_at: new Date().toISOString()
				})
				.eq('id', orderId);
			if (disputeErr) throw new Error(disputeErr.message);

			await supabase
				.from('webhook_events')
				.update({
					status: 'processed',
					error_message: disputeNote,
					processed_at: new Date().toISOString()
				})
				.eq('external_event_id', parsed.externalEventId);

			return { duplicate: false, outcome: 'processed', orderId };
		}

		if (action === 'refunded') {
			// Never auto-relist a unique piece on refund; mark for manual admin inspection
			const { error: refundErr } = await supabase
				.from('orders')
				.update({
					status: 'refunded',
					updated_at: new Date().toISOString()
				})
				.eq('id', orderId);
			if (refundErr) throw new Error(refundErr.message);

			await supabase
				.from('webhook_events')
				.update({
					status: 'processed',
					processed_at: new Date().toISOString()
				})
				.eq('external_event_id', parsed.externalEventId);

			return { duplicate: false, outcome: 'processed', orderId };
		}

		return { duplicate: false, outcome: 'ignored', orderId };
	} catch (err) {
		await supabase
			.from('webhook_events')
			.update({
				status: 'error',
				error_message: (err as Error).message,
				processed_at: new Date().toISOString()
			})
			.eq('external_event_id', parsed.externalEventId);
		throw err;
	}
}

export async function listAdminOrders(statusFilter?: string): Promise<{
	orders: AdminOrder[];
	error: string | null;
}> {
	try {
		await releaseExpiredReservations();
		const supabase = getSupabaseAdminClient();

		let query = supabase
			.from('orders')
			.select('*')
			.order('created_at', { ascending: false })
			.limit(200);

		if (statusFilter && statusFilter !== 'all') {
			if (statusFilter === 'ended') {
				query = query.in('status', ['expired', 'canceled', 'refunded']);
			} else {
				query = query.eq('status', statusFilter);
			}
		}

		const { data: orderRows, error } = await query;
		if (error) {
			return { orders: [], error: error.message };
		}

		const rows = orderRows || [];
		if (rows.length === 0) return { orders: [], error: null };

		const orderIds = rows.map((r) => r.id);
		const { data: itemRows } = await supabase
			.from('order_items')
			.select('*')
			.in('order_id', orderIds);

		const itemsByOrder = new Map<string, AdminOrder['items']>();
		for (const item of itemRows || []) {
			const list = itemsByOrder.get(item.order_id) || [];
			list.push({
				productId: Number(item.product_id),
				title: item.title_snapshot,
				priceCents: item.price_cents_snapshot,
				quantity: item.quantity,
				imageUrl: item.image_url_snapshot || null,
				originCep: item.origin_cep_snapshot,
				ownerType: item.owner_type_snapshot === 'partner' ? 'partner' : 'store'
			});
			itemsByOrder.set(item.order_id, list);
		}

		const orders: AdminOrder[] = rows.map((row) => ({
			id: row.id,
			orderCode: row.order_code,
			publicToken: row.public_token,
			status: row.status as OrderStatus,
			abacatepayBillingId: row.abacatepay_billing_id || null,
			abacatepayCheckoutUrl: row.abacatepay_checkout_url || null,
			customerName: row.customer_name,
			customerEmail: row.customer_email,
			customerPhone: row.customer_phone,
			customerTaxIdMasked: maskCpfForAdmin(row.customer_tax_id),
			shippingCep: row.shipping_cep,
			shippingStreet: row.shipping_street,
			shippingNumber: row.shipping_number,
			shippingComplement: row.shipping_complement || null,
			shippingDistrict: row.shipping_district,
			shippingCity: row.shipping_city,
			shippingState: row.shipping_state,
			shippingMethod: row.shipping_method,
			shippingAmountCents: row.shipping_amount_cents,
			trackingCode: row.tracking_code || null,
			subtotalCents: row.subtotal_cents,
			totalCents: row.total_cents,
			conflictNote: row.conflict_note || null,
			expiresAt: row.expires_at,
			paidAt: row.paid_at || null,
			createdAt: row.created_at,
			updatedAt: row.updated_at,
			items: itemsByOrder.get(row.id) || []
		}));

		return { orders, error: null };
	} catch (err) {
		return { orders: [], error: (err as Error).message };
	}
}

export async function updateAdminOrder(
	orderId: string,
	patch: {
		status?: 'preparing' | 'shipped' | 'delivered' | 'canceled';
		trackingCode?: string | null;
	}
): Promise<AdminOrder> {
	const supabase = getSupabaseAdminClient();
	const { data: current, error: loadErr } = await supabase
		.from('orders')
		.select('*')
		.eq('id', orderId)
		.maybeSingle();

	if (loadErr || !current) {
		throw new CheckoutValidationError('Pedido nao encontrado.', 'NOT_FOUND', 404);
	}

	if (patch.status === 'canceled' && current.status === 'pending_payment') {
		const { error: cancelErr } = await supabase.rpc('cancel_or_expire_order', {
			p_order_id: orderId,
			p_next_status: 'canceled'
		});
		if (cancelErr) throw new Error(cancelErr.message);
	} else {
		const updates: Record<string, unknown> = {
			updated_at: new Date().toISOString()
		};
		if (patch.status) {
			updates.status = patch.status;
		}
		if (patch.trackingCode !== undefined) {
			updates.tracking_code = patch.trackingCode ? patch.trackingCode.trim() : null;
		}
		const { error: updErr } = await supabase.from('orders').update(updates).eq('id', orderId);
		if (updErr) throw new Error(updErr.message);
	}

	if (patch.trackingCode !== undefined && patch.status === 'canceled' && current.status === 'pending_payment') {
		await supabase
			.from('orders')
			.update({ tracking_code: patch.trackingCode ? patch.trackingCode.trim() : null })
			.eq('id', orderId);
	}

	const { orders } = await listAdminOrders('all');
	const updated = orders.find((o) => o.id === orderId);
	if (!updated) throw new Error('Pedido atualizado nao encontrado.');
	return updated;
}
