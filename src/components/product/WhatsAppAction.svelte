<script lang="ts">
	import { onMount } from 'svelte';
	import type { Product } from '../../lib/catalog';
	import { buildSingleProductWhatsAppUrl, isProductAvailable } from '../../lib/catalog';
	import { addToGarimpo, garimpoItems, isInGarimpoList } from '../../stores/garimpo';
	import { openDrawer } from '../../stores/ui';

	interface Props {
		product: Product;
		absoluteUrl: string;
	}

	let { product, absoluteUrl }: Props = $props();

	let items = $state<ReturnType<typeof garimpoItems.get>>([]);
	let copied = $state(false);

	onMount(() => {
		const unsub = garimpoItems.subscribe((v) => (items = v));
		return () => unsub();
	});

	let available = $derived(isProductAvailable(product));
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
			href={whatsappUrl}
			target="_blank"
			rel="noopener noreferrer"
			class="w-full py-4 px-5 bg-[#F4F3EE] text-[#060606] hover:bg-white text-sm font-semibold tracking-tight flex items-center justify-center gap-2 transition-colors"
		>
			Comprar / Reservar no WhatsApp ↗
		</a>

		<button
			type="button"
			onclick={handleListAction}
			class="w-full py-3.5 px-5 border transition-colors text-sm font-medium cursor-pointer {inList
				? 'border-[#1E5645] bg-[#1E5645]/15 text-[#F4F3EE]'
				: 'border-[#363632] bg-transparent text-[#F4F3EE] hover:border-[#F4F3EE]'}"
		>
			{inList ? 'Na Lista de Garimpo — Abrir Lista' : '+ Adicionar à Lista de Garimpo'}
		</button>
	{:else}
		<div
			class="w-full py-4 px-5 bg-[#0F0F0E] border border-[#222220] text-[#8A8A84] text-sm font-mono-tech text-center uppercase tracking-wider"
		>
			Peça Indisponível no Momento
		</div>
	{/if}

	<div class="pt-2 flex items-center justify-between gap-4">
		<p class="text-xs text-[#8A8A84] leading-relaxed">
			Peça única. Atendimento e confirmação de disponibilidade direto pelo WhatsApp.
		</p>
		<button
			type="button"
			onclick={copyLink}
			class="shrink-0 font-mono-tech text-[11px] text-[#8A8A84] hover:text-[#F4F3EE] underline underline-offset-4 cursor-pointer"
		>
			{copied ? 'Link copiado' : 'Copiar link'}
		</button>
	</div>
</div>
