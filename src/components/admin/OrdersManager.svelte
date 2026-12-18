<script lang="ts">
	import { untrack } from 'svelte';
	import { buildOrderWhatsAppUrl } from '../../lib/catalog';
	import {
		formatCents,
		formatCep,
		formatCountdown,
		formatPhone,
		ORDER_STATUS_LABELS,
		ORDER_STATUS_TONE,
		type AdminOrder,
		type OrderStatusTone
	} from '../../lib/checkout';

	interface Props {
		initialOrders?: AdminOrder[];
		standalone?: boolean;
		onNotify?: (msg: string, type?: 'success' | 'error') => void;
	}

	let {
		initialOrders = [],
		standalone = false,
		onNotify = () => {}
	}: Props = $props();

	let orders = $state<AdminOrder[]>(untrack(() => initialOrders));
	let statusFilter = $state<string>('all');
	let searchQuery = $state('');
	let selectedOrderId = $state<string | null>(
		untrack(() => initialOrders[0]?.id ?? null)
	);
	let loading = $state(false);
	let savingId = $state<string | null>(null);
	let trackingDraft = $state<Record<string, string>>({});
	let theme = $state<'light' | 'dark'>('light');

	const TONE_STYLES: Record<OrderStatusTone, string> = {
		paid: 'background: var(--status-paid-bg); border-color: var(--status-paid-border); color: var(--status-paid-text);',
		pending: 'background: var(--status-pending-bg); border-color: var(--status-pending-border); color: var(--status-pending-text);',
		reserved: 'background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);',
		error: 'background: var(--status-error-bg); border-color: var(--status-error-border); color: var(--status-error-text);',
		neutral: 'background: var(--status-neutral-bg); border-color: var(--status-neutral-border); color: var(--status-neutral-text);'
	};

	const FILTER_TABS = [
		{ id: 'all', label: 'Todos' },
		{ id: 'pending_payment', label: 'Aguardando' },
		{ id: 'paid', label: 'Pagos' },
		{ id: 'preparing', label: 'Em separação' },
		{ id: 'shipped', label: 'Enviados' },
		{ id: 'ended', label: 'Expirados / Cancelados' }
	] as const;

	$effect(() => {
		if (typeof document !== 'undefined') {
			theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
		}
	});

	function toggleTheme() {
		const next: 'light' | 'dark' = theme === 'dark' ? 'light' : 'dark';
		theme = next;
		if (next === 'dark') {
			document.documentElement.dataset.theme = 'dark';
		} else {
			delete document.documentElement.dataset.theme;
		}
		try {
			localStorage.setItem('agaragem_theme', next);
		} catch {}
	}

	async function refreshOrders() {
		loading = true;
		try {
			const res = await fetch('/api/admin/orders?status=all', { cache: 'no-store' });
			if (!res.ok) throw new Error('Falha ao carregar pedidos');
			const data = (await res.json()) as { orders?: AdminOrder[] };
			if (data.orders) {
				orders = data.orders;
				if (!selectedOrderId && data.orders[0]) {
					selectedOrderId = data.orders[0].id;
				}
			}
		} catch {
			onNotify('Erro ao atualizar lista de pedidos.', 'error');
		} finally {
			loading = false;
		}
	}

	let filteredOrders = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return orders.filter((o) => {
			if (statusFilter !== 'all') {
				if (statusFilter === 'ended') {
					if (!['expired', 'canceled', 'refunded'].includes(o.status)) return false;
				} else if (o.status !== statusFilter) {
					return false;
				}
			}
			if (q) {
				const hay = [o.orderCode, o.customerName, o.customerEmail, o.shippingDistrict, ...o.items.map((i) => i.title)]
					.join(' ')
					.toLowerCase();
				if (!hay.includes(q)) return false;
			}
			return true;
		});
	});

	let selectedOrder = $derived(
		filteredOrders.find((o) => o.id === selectedOrderId) || filteredOrders[0] || null
	);

	async function updateOrderStatus(
		order: AdminOrder,
		nextStatus?: 'preparing' | 'shipped' | 'delivered' | 'canceled'
	) {
		savingId = order.id;
		try {
			const trackingCode =
				trackingDraft[order.id] !== undefined ? trackingDraft[order.id] : order.trackingCode;
			const res = await fetch(`/api/admin/orders/${order.id}`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					...(nextStatus ? { status: nextStatus } : {}),
					trackingCode: trackingCode ?? null
				})
			});
			const data = (await res.json()) as { order?: AdminOrder; error?: string };
			if (!res.ok || !data.order) {
				onNotify(data.error || 'Erro ao atualizar pedido.', 'error');
				return;
			}
			orders = orders.map((o) => (o.id === order.id ? data.order! : o));
			onNotify(`Pedido ${order.orderCode} atualizado.`);
		} catch {
			onNotify('Erro de conexao ao atualizar pedido.', 'error');
		} finally {
			savingId = null;
		}
	}

	function customerWhatsAppHref(order: AdminOrder): string {
		const digits = order.customerPhone.replace(/\D/g, '');
		const phone = digits.startsWith('55') ? digits : `55${digits}`;
		const msg = encodeURIComponent(
			`Ola ${order.customerName}, aqui e da A Garagem sobre seu pedido ${order.orderCode}.`
		);
		return `https://wa.me/${phone}?text=${msg}`;
	}
</script>

{#if standalone}
	<header class="sticky top-0 z-[40] bg-[var(--bg-canvas-alpha)] backdrop-blur-sm border-b border-[var(--border-hairline)]">
		<div class="max-w-[1440px] mx-auto px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
			<div class="flex items-center gap-4">
				<a href="/admin" class="inline-flex items-center gap-3">
					<img src="/brand/logo-agaragem-dark.webp" alt="a garagem" class="logo-for-light h-7 w-auto" />
					<img src="/brand/logo-agaragem.webp" alt="a garagem" class="logo-for-dark h-7 w-auto" />
					<span class="font-mono-tech text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 border border-[var(--border-strong)] text-[var(--ink-secondary)]">
						Admin · Pedidos
					</span>
				</a>
			</div>

			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					onclick={toggleTheme}
					class="px-3 py-2 border border-[var(--border-hairline)] hover:border-[var(--border-strong)] font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
				>
					{theme === 'dark' ? 'Tema Claro' : 'Tema Escuro'}
				</button>
				<a
					href="/admin"
					class="px-3 py-2 border border-[var(--border-hairline)] hover:border-[var(--border-strong)] font-mono-tech text-xs text-[var(--ink-primary)]"
				>
					← Voltar ao Painel
				</a>
				<a
					href="/"
					class="px-3 py-2 border border-[var(--border-hairline)] font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
				>
					Ver Loja ↗
				</a>
			</div>
		</div>
	</header>
{/if}

<div class="space-y-4 {standalone ? 'max-w-[1440px] mx-auto px-4 sm:px-8 py-6' : ''}">
	<!-- Filters & Actions -->
	<div class="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 space-y-3">
		<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
			<div class="flex flex-wrap gap-1.5">
				{#each FILTER_TABS as tab}
					<button
						type="button"
						onclick={() => (statusFilter = tab.id)}
						class="px-3 py-1.5 border font-mono-tech text-xs transition-colors cursor-pointer {statusFilter ===
						tab.id
							? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)] font-semibold'
							: 'bg-[var(--bg-sheet)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:text-[var(--ink-primary)]'}"
					>
						{tab.label}
					</button>
				{/each}
			</div>

			<div class="flex items-center gap-2">
				<input
					type="text"
					bind:value={searchQuery}
					placeholder="Codigo, cliente, bairro..."
					class="bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-1.5 text-xs text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none w-52"
				/>
				<button
					type="button"
					disabled={loading}
					onclick={refreshOrders}
					class="px-3 py-1.5 border border-[var(--border-strong)] bg-[var(--bg-sheet)] font-mono-tech text-xs text-[var(--ink-primary)] hover:border-[var(--ink-primary)] disabled:opacity-50 cursor-pointer"
				>
					{loading ? '...' : 'Atualizar'}
				</button>
			</div>
		</div>
	</div>

	{#if filteredOrders.length === 0}
		<div class="bg-[var(--bg-surface)] border border-[var(--border-hairline)] py-16 px-6 text-center font-mono-tech text-sm text-[var(--ink-secondary)]">
			Nenhum pedido registrado para este filtro ainda.
		</div>
	{:else}
		<div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
			<!-- Dense Orders Table -->
			<div class="lg:col-span-7 bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-x-auto">
				<table class="w-full text-left border-collapse">
					<thead>
						<tr class="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
							<th class="px-4 py-3 font-normal">Pedido</th>
							<th class="px-4 py-3 font-normal">Cliente</th>
							<th class="px-4 py-3 font-normal">Status</th>
							<th class="px-4 py-3 font-normal text-right">Total</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-[var(--border-hairline)]">
						{#each filteredOrders as o (o.id)}
							{@const style = TONE_STYLES[ORDER_STATUS_TONE[o.status] || 'neutral']}
							<tr
								onclick={() => (selectedOrderId = o.id)}
								class="cursor-pointer transition-colors {selectedOrder?.id === o.id
									? 'bg-[var(--bg-surface-hover)]'
									: 'hover:bg-[var(--bg-surface-hover)]/60'}"
							>
								<td class="px-4 py-3 align-top">
									<p class="font-mono-tech text-xs font-semibold text-[var(--ink-primary)] tabular-nums">
										{o.orderCode}
									</p>
									<p class="font-mono-tech text-[10px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
										{new Date(o.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
									</p>
								</td>
								<td class="px-4 py-3 align-top">
									<p class="text-xs sm:text-sm font-medium text-[var(--ink-primary)]">{o.customerName}</p>
									<p class="font-mono-tech text-[11px] text-[var(--ink-secondary)]">
										{o.shippingDistrict} · {o.items.length} peça(s)
									</p>
									{#if o.conflictNote}
										<span
											class="inline-block mt-1 px-1.5 py-0.5 border font-mono-tech text-[10px] uppercase"
											style="background: var(--status-error-bg); border-color: var(--status-error-border); color: var(--status-error-text);"
										>
											{o.conflictNote.includes('DISPUTA') ? 'Disputa / Perda' : 'Conflito estoque'}
										</span>
									{/if}
								</td>
								<td class="px-4 py-3 align-top">
									<span class="inline-block px-2 py-0.5 border font-mono-tech text-[10px] uppercase" style={style}>
										{ORDER_STATUS_LABELS[o.status] || o.status}
									</span>
								</td>
								<td class="px-4 py-3 align-top text-right font-mono-tech text-xs sm:text-sm text-[var(--ink-primary)] tabular-nums whitespace-nowrap">
									{formatCents(o.totalCents)}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<!-- Selected Order Inspector -->
			{#if selectedOrder}
				{@const o = selectedOrder}
				{@const curTracking = trackingDraft[o.id] ?? o.trackingCode ?? ''}
				<aside class="lg:col-span-5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 space-y-5">
					<div class="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
						<div>
							<p class="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
								Detalhe operacional
							</p>
							<h2 class="text-xl font-semibold font-mono-tech text-[var(--ink-primary)] tabular-nums">
								{o.orderCode}
							</h2>
						</div>
						<a
							href={`/pedido/${encodeURIComponent(o.publicToken)}`}
							target="_blank"
							rel="noopener noreferrer"
							class="font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] underline underline-offset-4"
						>
							Pagina cliente ↗
						</a>
					</div>

					{#if o.conflictNote}
						<div
							class="p-3 border text-xs"
							style="background: var(--status-error-bg); border-color: var(--status-error-border); color: var(--status-error-text);"
						>
							{o.conflictNote}
						</div>
					{/if}

					{#if o.status === 'pending_payment'}
						<div
							class="p-3 border font-mono-tech text-xs"
							style="background: var(--status-pending-bg); border-color: var(--status-pending-border); color: var(--status-pending-text);"
						>
							Reserva expira em: <strong class="tabular-nums">{formatCountdown(o.expiresAt)}</strong>
						</div>
					{/if}

					<div class="space-y-2 text-xs">
						<p class="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
							Comprador &amp; Endereco Manaus
						</p>
						<p class="text-sm font-medium text-[var(--ink-primary)]">
							{o.customerName} · <span class="font-mono-tech text-xs text-[var(--ink-secondary)]">{o.customerTaxIdMasked}</span>
						</p>
						<p class="font-mono-tech text-xs text-[var(--ink-secondary)]">
							{o.customerEmail} · {formatPhone(o.customerPhone)}
						</p>
						<p class="text-xs text-[var(--ink-body)] leading-relaxed pt-1">
							{o.shippingStreet}, {o.shippingNumber}
							{o.shippingComplement ? ` — ${o.shippingComplement}` : ''}<br />
							{o.shippingDistrict} · {o.shippingCity}/{o.shippingState} · CEP {formatCep(o.shippingCep)}
						</p>
						<div class="pt-1 flex flex-wrap gap-2">
							<a
								href={customerWhatsAppHref(o)}
								target="_blank"
								rel="noopener noreferrer"
								class="px-3 py-1.5 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-mono-tech text-[11px] font-semibold"
							>
								WhatsApp do cliente ↗
							</a>
							<a
								href={buildOrderWhatsAppUrl(o.orderCode, o.totalCents)}
								target="_blank"
								rel="noopener noreferrer"
								class="px-3 py-1.5 border border-[var(--border-hairline)] font-mono-tech text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
							>
								Link suporte ↗
							</a>
						</div>
					</div>

					<div class="border-t border-[var(--border-hairline)] pt-4 space-y-2">
						<p class="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
							Peças ({o.items.length})
						</p>
						<div class="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
							{#each o.items as item}
								<div class="py-2 flex items-center justify-between gap-3 text-xs">
									<span class="text-[var(--ink-primary)] truncate">#{item.productId} · {item.title}</span>
									<span class="font-mono-tech text-[var(--ink-primary)] tabular-nums shrink-0">
										{formatCents(item.priceCents)}
									</span>
								</div>
							{/each}
						</div>
						<div class="flex justify-between font-mono-tech text-xs text-[var(--ink-secondary)] pt-1">
							<span>Frete ({o.shippingMethod})</span>
							<span class="tabular-nums text-[var(--ink-primary)]">{formatCents(o.shippingAmountCents)}</span>
						</div>
						<div class="flex justify-between font-mono-tech text-sm font-semibold text-[var(--ink-primary)]">
							<span>Total</span>
							<span class="tabular-nums">{formatCents(o.totalCents)}</span>
						</div>
					</div>

					<div class="border-t border-[var(--border-hairline)] pt-4 space-y-3">
						<label class="block space-y-1">
							<span class="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
								Rastreio / Nota de entrega
							</span>
							<div class="flex gap-2">
								<input
									type="text"
									value={curTracking}
									oninput={(e) =>
										(trackingDraft = {
											...trackingDraft,
											[o.id]: (e.currentTarget as HTMLInputElement).value
										})}
									placeholder="Ex: Saiu via motoboy as 14h"
									class="flex-1 bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2 text-xs text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
								/>
								<button
									type="button"
									disabled={savingId === o.id}
									onclick={() => updateOrderStatus(o)}
									class="px-3 py-2 border border-[var(--border-strong)] font-mono-tech text-xs text-[var(--ink-primary)] hover:border-[var(--ink-primary)] cursor-pointer"
								>
									Salvar nota
								</button>
							</div>
						</label>

						<div class="flex flex-wrap gap-2 pt-1">
							{#if ['paid', 'preparing', 'shipped'].includes(o.status)}
								<button
									type="button"
									disabled={savingId === o.id}
									onclick={() => updateOrderStatus(o, 'preparing')}
									class="px-3 py-1.5 border border-[var(--border-strong)] font-mono-tech text-xs text-[var(--ink-primary)] hover:border-[var(--ink-primary)] cursor-pointer"
								>
									Em separação
								</button>
								<button
									type="button"
									disabled={savingId === o.id}
									onclick={() => updateOrderStatus(o, 'shipped')}
									class="px-3 py-1.5 border border-[var(--border-strong)] font-mono-tech text-xs text-[var(--ink-primary)] hover:border-[var(--ink-primary)] cursor-pointer"
								>
									Saiu para entrega
								</button>
								<button
									type="button"
									disabled={savingId === o.id}
									onclick={() => updateOrderStatus(o, 'delivered')}
									class="px-3 py-1.5 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-mono-tech text-xs font-semibold cursor-pointer"
								>
									Marcar Entregue
								</button>
							{:else if o.status === 'pending_payment'}
								<button
									type="button"
									disabled={savingId === o.id}
									onclick={() => updateOrderStatus(o, 'canceled')}
									class="px-3 py-1.5 border font-mono-tech text-xs cursor-pointer"
									style="background: var(--status-error-bg); border-color: var(--status-error-border); color: var(--status-error-text);"
								>
									Cancelar reserva e liberar peça(s)
								</button>
							{/if}
						</div>
					</div>
				</aside>
			{/if}
		</div>
	{/if}
</div>
