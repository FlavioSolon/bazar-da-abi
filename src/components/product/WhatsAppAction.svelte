<script lang="ts">
	import { onMount } from 'svelte';
	import type { GarimpoItem, Product } from '../../lib/catalog';
	import { buildSingleProductWhatsAppUrl, isProductAvailable } from '../../lib/catalog';
	import { formatCountdown, isProductReserved } from '../../lib/checkout';
	import { addToGarimpo, garimpoItems, isInGarimpoList } from '../../stores/garimpo';
	import { openDrawer } from '../../stores/ui';

	interface Props {
		product: Product;
		absoluteUrl: string;
	}

	let { product, absoluteUrl }: Props = $props();

	let items = $state<readonly GarimpoItem[]>([]);
	let copied = $state(false);
	let nowMs = $state(Date.now());

	onMount(() => {
		const unsub = garimpoItems.subscribe((v) => (items = v));
		const timer = product.reserved_until
			? setInterval(() => {
					nowMs = Date.now();
				}, 1000)
			: null;
		return () => {
			unsub();
			if (timer) clearInterval(timer);
		};
	});

	let reserved = $derived(isProductReserved(product, nowMs));
	let available = $derived(isProductAvailable(product, nowMs));
	let inList = $derived(isInGarimpoList(product.id, items));
	let whatsappUrl = $derived(buildSingleProductWhatsAppUrl(product, absoluteUrl));

	function handleListAction() {
		if (!available) return;
		if (inList) {
			openDrawer();
		} else {
			addToGarimpo(product);
		}
	}

	async function copyLink() {
		try {
			await navigator.clipboard.writeText(absoluteUrl);
			copied = true;
			setTimeout(() => (copied = false), 2200);
		} catch {
			// Ignore clipboard errors
		}
	}
</script>

<div class="space-y-3 pt-2">
	{#if available}
		<a
			href={`/checkout?item=${product.id}`}
			class="w-full py-4 px-5 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-sm font-semibold tracking-tight flex items-center justify-center gap-2 transition-colors"
		>
			Comprar agora ↗
		</a>

		<button
			type="button"
			onclick={handleListAction}
			class="w-full py-3.5 px-5 border transition-colors text-sm font-medium cursor-pointer {inList
				? 'border-[#1E5645] bg-[#1E5645]/15 text-[var(--ink-primary)]'
				: 'border-[var(--border-strong)] bg-transparent text-[var(--ink-primary)] hover:border-[var(--ink-primary)]'}"
		>
			{inList ? 'Na Lista de Garimpo — Abrir Lista' : '+ Adicionar à Lista de Garimpo'}
		</button>
	{:else if reserved}
		<div
			class="w-full py-4 px-5 border text-xs font-mono-tech text-center uppercase tracking-wider"
			style="background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);"
		>
			Reservada — aguarda pagamento ({formatCountdown(product.reserved_until, nowMs)})
		</div>
	{:else}
		<div
			class="w-full py-4 px-5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] text-sm font-mono-tech text-center uppercase tracking-wider"
		>
			Peça Indisponível no Momento
		</div>
	{/if}

	<div class="pt-2 flex flex-wrap items-center justify-between gap-4">
		<p class="text-xs text-[var(--ink-secondary)] leading-relaxed">
			Peça única. Pagamento online via Pix ou Cartão com entrega em Manaus.
		</p>
		<div class="flex items-center gap-4 shrink-0">
			<a
				href={whatsappUrl}
				target="_blank"
				rel="noopener noreferrer"
				class="font-mono-tech text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] underline underline-offset-4"
			>
				Dúvidas pelo WhatsApp ↗
			</a>
			<button
				type="button"
				onclick={copyLink}
				class="font-mono-tech text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] underline underline-offset-4 cursor-pointer"
			>
				{copied ? 'Link copiado' : 'Copiar link'}
			</button>
		</div>
	</div>
</div>
