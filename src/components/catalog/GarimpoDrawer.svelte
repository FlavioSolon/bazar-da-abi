<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import type { GarimpoItem } from '../../lib/catalog';
	import { lockPageScroll, unlockPageScroll } from '../../lib/scrollLock';
	import {
		buildGarimpoListWhatsAppUrl,
		formatIndex,
		formatPrice,
		getDisplayCategory
	} from '../../lib/catalog';
	import {
		clearGarimpo,
		garimpoCount,
		garimpoItems,
		garimpoTotal,
		removeFromGarimpo,
		updateGarimpoQty
	} from '../../stores/garimpo';
	import { closeDrawer, isDrawerOpen } from '../../stores/ui';

	let open = $state(false);
	let items = $state<readonly GarimpoItem[]>([]);
	let count = $state(0);
	let total = $state(0);
	let origin = $state('https://agaragem.online');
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

	onMount(() => {
		origin = window.location.origin;
		const u1 = isDrawerOpen.subscribe((v) => {
			open = v;
			syncScrollLock(v);
		});
		const u2 = garimpoItems.subscribe((v) => (items = v));
		const u3 = garimpoCount.subscribe((v) => (count = v));
		const u4 = garimpoTotal.subscribe((v) => (total = v));
		return () => {
			u1();
			u2();
			u3();
			u4();
			syncScrollLock(false);
		};
	});

	onDestroy(() => {
		syncScrollLock(false);
	});

	function handleKeydown(e: KeyboardEvent) {
		if (open && e.key === 'Escape') {
			closeDrawer();
		}
	}

	let whatsappUrl = $derived(
		items.length > 0 ? buildGarimpoListWhatsAppUrl(items, origin) : '#'
	);
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
	<div
		class="fixed inset-0 z-[80] flex justify-end"
		role="dialog"
		aria-modal="true"
		aria-label="Lista de Garimpo"
	>
		<button
			type="button"
			class="fixed inset-0 bg-black/65 lg:backdrop-blur-xs cursor-default"
			onclick={closeDrawer}
			aria-label="Fechar lista"
			tabindex="-1"
		></button>

		<aside
			class="relative z-10 w-full max-w-md bg-[var(--bg-sheet)] border-l border-[var(--border-hairline)] h-full max-h-[100dvh] flex flex-col"
		>
			<div class="h-16 px-6 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
				<div class="flex items-center gap-3">
					<span class="text-sm font-semibold tracking-tight text-[var(--ink-primary)]">
						Lista de Garimpo
					</span>
					<span class="font-mono-tech text-xs text-[var(--ink-secondary)]">
						({count})
					</span>
				</div>

				<button
					type="button"
					onclick={closeDrawer}
					class="font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-[var(--border-hairline)] px-2.5 py-1 cursor-pointer"
					aria-label="Fechar Lista de Garimpo"
				>
					Fechar ×
				</button>
			</div>

			<div class="flex-1 overflow-y-auto overscroll-contain ios-scroll divide-y divide-[var(--border-hairline)]">
				{#if items.length === 0}
					<div class="h-full flex flex-col items-center justify-center p-8 text-center">
						<div class="w-full max-w-xs border border-[var(--border-hairline)] p-8 relative overflow-hidden">
							<div class="doodle-texture absolute inset-0 opacity-[0.05] pointer-events-none"></div>
							<p class="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)] mb-2">
								00. Vazia
							</p>
							<p class="text-sm text-[var(--ink-secondary)] leading-relaxed">
								Adicione peças do acervo para montar uma reserva única pelo WhatsApp.
							</p>
						</div>
					</div>
				{:else}
					{#each items as item, idx (item.id)}
						<div class="p-4 sm:p-5 flex gap-4 items-start">
							<a href={`/peca/${item.id}`} onclick={closeDrawer} class="shrink-0 block">
								{#if item.image_1}
									<img
										src={item.image_1}
										alt={item.title}
										class="w-16 h-20 object-cover bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
									/>
								{:else}
									<div
										class="w-16 h-20 bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center font-mono-tech text-[10px] text-[var(--ink-muted)]"
									>
										Sem foto
									</div>
								{/if}
							</a>

							<div class="flex-1 min-w-0">
								<div class="flex items-start justify-between gap-2">
									<span class="font-mono-tech text-[11px] text-[var(--ink-muted)]">
										{formatIndex(idx + 1)}
									</span>
									<button
										type="button"
										onclick={() => removeFromGarimpo(item.id)}
										class="font-mono-tech text-xs text-[var(--ink-muted)] hover:text-[#E03E2D] transition-colors cursor-pointer"
										aria-label={`Remover ${item.title} da lista`}
									>
										×
									</button>
								</div>

								<a
									href={`/peca/${item.id}`}
									onclick={closeDrawer}
									class="text-sm font-medium text-[var(--ink-primary)] hover:underline underline-offset-4 block mt-0.5 line-clamp-2"
								>
									{item.title}
								</a>

								<p class="font-mono-tech text-[11px] text-[var(--ink-secondary)] mt-1">
									{getDisplayCategory(item.category)}{item.size ? ` · Tam. ${item.size}` : ''}
								</p>

								<div class="mt-3 flex items-center justify-between gap-3">
									<span class="font-mono-tech text-sm text-[var(--ink-primary)]">
										{formatPrice(item.price)}
									</span>

									{#if item.quantity > 1}
										<div class="inline-flex items-center border border-[var(--border-hairline)]">
											<button
												type="button"
												onclick={() => updateGarimpoQty(item.id, item.qty - 1)}
												class="w-6 h-6 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
												aria-label="Diminuir quantidade"
											>
												-
											</button>
											<span class="font-mono-tech text-xs px-2 text-[var(--ink-primary)]">{item.qty}</span>
											<button
												type="button"
												onclick={() => updateGarimpoQty(item.id, item.qty + 1)}
												class="w-6 h-6 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
												aria-label="Aumentar quantidade"
											>
												+
											</button>
										</div>
									{/if}
								</div>
							</div>
						</div>
					{/each}
				{/if}
			</div>

			{#if items.length > 0}
				<div class="px-5 sm:px-6 pt-5 sm:pt-6 pb-safe-lg border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-4 shrink-0">
					<div class="flex items-baseline justify-between">
						<span class="font-mono-tech text-xs uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
							Total estimado
						</span>
						<span class="font-mono-tech text-lg font-semibold text-[var(--ink-primary)]">
							{formatPrice(total)}
						</span>
					</div>

					<a
						href="/checkout"
						onclick={closeDrawer}
						class="w-full py-3.5 px-4 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-sm font-semibold tracking-tight flex items-center justify-center gap-2 transition-colors"
					>
						Ir para o Checkout ↗
					</a>

					<div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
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
							onclick={clearGarimpo}
							class="font-mono-tech text-[11px] text-[var(--ink-secondary)] hover:text-[#E03E2D] underline underline-offset-4 cursor-pointer"
						>
							Limpar lista
						</button>
					</div>
				</div>
			{/if}
		</aside>
	</div>
{/if}
