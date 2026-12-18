<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { buildOrderWhatsAppUrl } from '../../lib/catalog';
	import {
		formatCents,
		formatCountdown,
		ORDER_STATUS_LABELS,
		ORDER_STATUS_TONE,
		type OrderStatusTone,
		type PublicOrderStatus
	} from '../../lib/checkout';

	interface Props {
		token: string;
		initialOrder: PublicOrderStatus;
	}

	let { token, initialOrder }: Props = $props();
	let order = $state<PublicOrderStatus>(untrack(() => initialOrder));
	let nowMs = $state(Date.now());

	const TONE_STYLES: Record<OrderStatusTone, string> = {
		paid: 'background: var(--status-paid-bg); border-color: var(--status-paid-border); color: var(--status-paid-text);',
		pending: 'background: var(--status-pending-bg); border-color: var(--status-pending-border); color: var(--status-pending-text);',
		reserved: 'background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);',
		error: 'background: var(--status-error-bg); border-color: var(--status-error-border); color: var(--status-error-text);',
		neutral: 'background: var(--status-neutral-bg); border-color: var(--status-neutral-border); color: var(--status-neutral-text);'
	};

	onMount(() => {
		const clock = setInterval(() => {
			nowMs = Date.now();
		}, 1000);

		const poll = setInterval(async () => {
			if (order.status !== 'pending_payment') return;
			try {
				const res = await fetch(`/api/orders/${encodeURIComponent(token)}/status`, {
					cache: 'no-store'
				});
				if (!res.ok) return;
				const data = (await res.json()) as { order?: PublicOrderStatus };
				if (data.order) {
					order = data.order;
				}
			} catch {
				// Ignore transient polling failures
			}
		}, 4500);

		return () => {
			clearInterval(clock);
			clearInterval(poll);
		};
	});

	let statusLabel = $derived(ORDER_STATUS_LABELS[order.status] || order.status);
	let statusStyle = $derived(TONE_STYLES[ORDER_STATUS_TONE[order.status] || 'neutral']);
	let isPending = $derived(order.status === 'pending_payment');
	let countdown = $derived(formatCountdown(order.expiresAt, nowMs));
	let whatsappUrl = $derived(buildOrderWhatsAppUrl(order.orderCode, order.totalCents));
</script>

<div class="max-w-[960px] mx-auto px-4 sm:px-8 pt-8 sm:pt-12 pb-16 w-full space-y-8">
	<div class="border-b border-[var(--border-hairline)] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
		<div>
			<p class="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[var(--ink-secondary)] mb-2">
				Acompanhamento do pedido
			</p>
			<h1 class="text-2xl sm:text-4xl font-semibold tracking-[-0.03em] text-[var(--ink-primary)] font-mono-tech tabular-nums">
				{order.orderCode}
			</h1>
		</div>

		<span
			class="inline-flex items-center px-3 py-1.5 border font-mono-tech text-xs uppercase tracking-[0.1em] self-start sm:self-auto"
			style={statusStyle}
		>
			{statusLabel}
		</span>
	</div>

	{#if isPending}
		<div
			class="p-5 border space-y-4"
			style="background: var(--status-pending-bg); border-color: var(--status-pending-border); color: var(--status-pending-text);"
		>
			<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
				<div>
					<p class="text-sm font-semibold">Reserva ativa aguardando confirmação do pagamento</p>
					<p class="text-xs opacity-90 mt-1">
						Tempo restante da reserva: <strong class="font-mono-tech tabular-nums">{countdown}</strong>
					</p>
				</div>

				{#if order.checkoutUrl}
					<a
						href={order.checkoutUrl}
						class="shrink-0 px-5 py-3 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-xs font-semibold tracking-tight transition-colors inline-flex items-center justify-center"
					>
						Retomar pagamento na AbacatePay ↗
					</a>
				{/if}
			</div>
			<p class="font-mono-tech text-[11px] opacity-85">
				Esta página atualiza automaticamente assim que a AbacatePay confirmar o Pix ou cartão.
			</p>
		</div>
	{/if}

	<div class="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
		<div class="md:col-span-7 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
			<h2 class="font-mono-tech text-xs uppercase tracking-[0.12em] text-[var(--ink-secondary)] border-b border-[var(--border-hairline)] pb-3">
				Peças do pedido ({order.items.length})
			</h2>

			<div class="divide-y divide-[var(--border-hairline)]">
				{#each order.items as item}
					<div class="py-3.5 flex items-center gap-4">
						{#if item.imageUrl}
							<img
								src={item.imageUrl}
								alt={item.title}
								class="w-12 h-16 object-cover border border-[var(--border-hairline)] bg-[var(--bg-sheet)] shrink-0"
							/>
						{/if}
						<div class="flex-1 min-w-0">
							<p class="text-sm font-medium text-[var(--ink-primary)] truncate">{item.title}</p>
							<p class="font-mono-tech text-xs text-[var(--ink-secondary)] mt-0.5">
								Qtd: {item.quantity}
							</p>
						</div>
						<span class="font-mono-tech text-xs sm:text-sm text-[var(--ink-primary)] tabular-nums shrink-0">
							{formatCents(item.priceCents)}
						</span>
					</div>
				{/each}
			</div>
		</div>

		<div class="md:col-span-5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
			<h2 class="font-mono-tech text-xs uppercase tracking-[0.12em] text-[var(--ink-secondary)] border-b border-[var(--border-hairline)] pb-3">
				Valores e entrega
			</h2>

			<dl class="space-y-2.5 text-xs font-mono-tech">
				<div class="flex justify-between gap-4">
					<dt class="text-[var(--ink-secondary)]">Subtotal</dt>
					<dd class="text-[var(--ink-primary)] tabular-nums">{formatCents(order.subtotalCents)}</dd>
				</div>
				<div class="flex justify-between gap-4">
					<dt class="text-[var(--ink-secondary)]">Entrega ({order.shippingCity}/{order.shippingState})</dt>
					<dd class="text-[var(--ink-primary)] tabular-nums">{formatCents(order.shippingAmountCents)}</dd>
				</div>
				<div class="flex justify-between gap-4 pt-2 border-t border-[var(--border-hairline)] text-sm font-semibold">
					<dt class="text-[var(--ink-primary)]">Total</dt>
					<dd class="text-[var(--ink-primary)] tabular-nums">{formatCents(order.totalCents)}</dd>
				</div>
				{#if order.trackingCode}
					<div class="pt-3 border-t border-[var(--border-hairline)] space-y-1">
						<dt class="text-[var(--ink-secondary)] uppercase tracking-[0.08em]">Rastreio / Nota de entrega</dt>
						<dd class="text-[var(--ink-primary)] break-words">{order.trackingCode}</dd>
					</div>
				{/if}
			</dl>

			<div class="pt-2 space-y-2.5">
				<a
					href={whatsappUrl}
					target="_blank"
					rel="noopener noreferrer"
					class="w-full py-3 px-4 border border-[var(--border-strong)] hover:border-[var(--ink-primary)] text-[var(--ink-primary)] text-xs font-semibold flex items-center justify-center transition-colors"
				>
					Falar no WhatsApp sobre este pedido ↗
				</a>
				<a
					href="/"
					class="w-full py-2.5 px-4 text-center block font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
				>
					← Voltar ao Acervo
				</a>
			</div>
		</div>
	</div>
</div>
