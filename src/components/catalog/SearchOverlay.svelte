<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import type { Product } from '../../lib/catalog';
	import { lockPageScroll, unlockPageScroll } from '../../lib/scrollLock';
	import {
		formatIndex,
		formatPrice,
		getDisplayCategory,
		isProductAvailable
	} from '../../lib/catalog';
	import { isSearchOpen, closeSearch } from '../../stores/ui';

	interface Props {
		products?: Product[];
	}

	let { products = [] }: Props = $props();

	let open = $state(false);
	let query = $state('');
	let activeIndex = $state(0);
	let inputEl: HTMLInputElement | null = $state(null);
	let hasScrollLock = false;

	function syncScrollLock(isOpen: boolean) {
		if (isOpen && !hasScrollLock) {
			hasScrollLock = true;
			lockPageScroll();
		} else if (!isOpen && hasScrollLock) {
			hasScrollLock = false;
			unlockPageScroll();
		}
	}

	let results = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return products.slice(0, 8);
		return products
			.filter((p) => {
				const haystack = [p.title, getDisplayCategory(p.category), p.description, p.color, p.size]
					.filter(Boolean)
					.join(' ')
					.toLowerCase();
				return haystack.includes(q);
			})
			.slice(0, 10);
	});

	$effect(() => {
		if (activeIndex >= results.length) {
			activeIndex = Math.max(0, results.length - 1);
		}
	});

	onMount(() => {
		const unsub = isSearchOpen.subscribe(async (val) => {
			open = val;
			syncScrollLock(val);
			if (val) {
				query = '';
				activeIndex = 0;
				await tick();
				inputEl?.focus({ preventScroll: true });
			}
		});
		return () => {
			unsub();
			syncScrollLock(false);
		};
	});

	onDestroy(() => {
		syncScrollLock(false);
	});

	function handleKeydown(e: KeyboardEvent) {
		if (!open) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			closeSearch();
		} else if (e.key === 'ArrowDown') {
			e.preventDefault();
			if (results.length > 0) activeIndex = (activeIndex + 1) % results.length;
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			if (results.length > 0) activeIndex = (activeIndex - 1 + results.length) % results.length;
		} else if (e.key === 'Enter' && results[activeIndex]) {
			e.preventDefault();
			window.location.href = `/peca/${results[activeIndex].id}`;
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
	<div
		class="fixed inset-0 z-[90] bg-black/75 lg:backdrop-blur-xs flex items-start justify-center pt-16 sm:pt-24 px-4"
		role="dialog"
		aria-modal="true"
		aria-label="Buscar no acervo"
	>
		<button
			type="button"
			class="fixed inset-0 cursor-default"
			onclick={closeSearch}
			aria-label="Fechar busca"
			tabindex="-1"
		></button>

		<div
			class="relative z-10 w-full max-w-2xl bg-[var(--bg-sheet)] border border-[var(--border-strong)] flex flex-col max-h-[75vh] max-h-[75dvh]"
		>
			<div class="flex items-center border-b border-[var(--border-hairline)] px-4">
				<span class="font-mono-tech text-xs text-[var(--ink-muted)] mr-3 select-none">/</span>
				<input
					bind:this={inputEl}
					bind:value={query}
					type="text"
					placeholder="Buscar peça, categoria, cor ou tamanho..."
					class="w-full py-4 bg-transparent text-[var(--ink-primary)] placeholder-[var(--ink-muted)] text-sm sm:text-base focus:outline-none"
				/>
				<button
					type="button"
					onclick={closeSearch}
					class="font-mono-tech text-[11px] uppercase tracking-wider text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-[var(--border-hairline)] px-2 py-1 ml-2 shrink-0 cursor-pointer"
				>
					ESC
				</button>
			</div>

			<div class="overflow-y-auto overscroll-contain ios-scroll divide-y divide-[var(--border-hairline)]">
				{#if results.length === 0}
					<div class="py-12 px-6 text-center">
						<p class="text-sm text-[var(--ink-secondary)]">Nenhuma peça encontrada para "{query}".</p>
					</div>
				{:else}
					<div class="px-4 py-2 bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] flex justify-between">
						<span class="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
							{query.trim() ? 'Resultados' : 'Destaques do acervo'}
						</span>
						<span class="font-mono-tech text-[10px] text-[var(--ink-muted)]">
							{results.length} {results.length === 1 ? 'peça' : 'peças'}
						</span>
					</div>

					{#each results as item, i (item.id)}
						<a
							href={`/peca/${item.id}`}
							onclick={closeSearch}
							onmouseenter={() => (activeIndex = i)}
							class="flex items-center gap-4 px-4 py-3 transition-colors {i === activeIndex
								? 'bg-[var(--bg-surface-hover)]'
								: 'hover:bg-[var(--bg-surface-hover)]'}"
						>
							{#if item.image_1}
								<img
									src={item.image_1}
									alt={item.title}
									class="w-11 h-14 object-cover bg-[var(--bg-surface)] border border-[var(--border-hairline)] shrink-0"
									loading="lazy"
								/>
							{:else}
								<div
									class="w-11 h-14 bg-[var(--bg-surface)] border border-[var(--border-hairline)] shrink-0 flex items-center justify-center font-mono-tech text-[9px] text-[var(--ink-muted)]"
								>
									S/F
								</div>
							{/if}

							<div class="flex-1 min-w-0">
								<div class="flex items-center gap-2">
									<p class="text-sm font-medium text-[var(--ink-primary)] truncate">{item.title}</p>
									{#if !isProductAvailable(item)}
										<span
											class="font-mono-tech text-[9px] uppercase tracking-wider px-1.5 py-0.5 bg-[#E03E2D]/15 text-[#E03E2D] border border-[#E03E2D]/40 shrink-0"
										>
											Indisponível
										</span>
									{/if}
								</div>
								<p class="font-mono-tech text-[11px] text-[var(--ink-secondary)] truncate mt-0.5">
									{getDisplayCategory(item.category)}{item.size ? ` · Tam. ${item.size}` : ''}
								</p>
							</div>

							<span class="font-mono-tech text-sm text-[var(--ink-primary)] shrink-0">
								{formatPrice(item.price)}
							</span>
						</a>
					{/each}
				{/if}
			</div>
		</div>
	</div>
{/if}
