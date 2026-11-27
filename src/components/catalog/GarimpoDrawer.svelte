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
	let origin = $state('https://agaragem.netlify.app');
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
			class="fixed inset-0 bg-[#060606]/75 backdrop-blur-xs cursor-default"
			onclick={closeDrawer}
			aria-label="Fechar lista"
			tabindex="-1"
		></button>

		<aside
			class="relative z-10 w-full max-w-md bg-[#0F0F0E] border-l border-[#222220] h-full max-h-[100dvh] flex flex-col"
		>
			<div class="h-16 px-6 border-b border-[#222220] flex items-center justify-between shrink-0">
				<div class="flex items-center gap-3">
					<span class="text-sm font-semibold tracking-tight text-[#F4F3EE]">
						Lista de Garimpo
					</span>
					<span class="font-mono-tech text-xs text-[#8A8A84]">
						({count})
					</span>
				</div>

				<button
					type="button"
					onclick={closeDrawer}
					class="font-mono-tech text-xs text-[#8A8A84] hover:text-[#F4F3EE] border border-[#222220] px-2.5 py-1 cursor-pointer"
					aria-label="Fechar Lista de Garimpo"
				>
					Fechar ×
				</button>
			</div>

			<div class="flex-1 overflow-y-auto overscroll-contain ios-scroll divide-y divide-[#222220]">
				{#if items.length === 0}
					<div class="h-full flex flex-col items-center justify-center p-8 text-center">
						<div class="w-full max-w-xs border border-[#222220] p-8 relative overflow-hidden">
							<div class="doodle-texture absolute inset-0 opacity-[0.05] pointer-events-none"></div>
							<p class="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#5A5A55] mb-2">
								00. Vazia
							</p>
							<p class="text-sm text-[#8A8A84] leading-relaxed">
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
										class="w-16 h-20 object-cover bg-[#060606] border border-[#222220]"
									/>
								{:else}
									<div
										class="w-16 h-20 bg-[#060606] border border-[#222220] flex items-center justify-center font-mono-tech text-[10px] text-[#5A5A55]"
									>
										Sem foto
									</div>
								{/if}
							</a>

							<div class="flex-1 min-w-0">
								<div class="flex items-start justify-between gap-2">
									<span class="font-mono-tech text-[11px] text-[#5A5A55]">
										{formatIndex(idx + 1)}
									</span>
									<button
										type="button"
										onclick={() => removeFromGarimpo(item.id)}
										class="font-mono-tech text-xs text-[#5A5A55] hover:text-[#E03E2D] transition-colors cursor-pointer"
										aria-label={`Remover ${item.title} da lista`}
									>
										×
									</button>
								</div>

								<a
									href={`/peca/${item.id}`}
									onclick={closeDrawer}
									class="text-sm font-medium text-[#F4F3EE] hover:underline underline-offset-4 block mt-0.5 line-clamp-2"
								>
									{item.title}
								</a>

								<p class="font-mono-tech text-[11px] text-[#8A8A84] mt-1">
									{getDisplayCategory(item.category)}{item.size ? ` · Tam. ${item.size}` : ''}
								</p>

								<div class="mt-3 flex items-center justify-between gap-3">
									<span class="font-mono-tech text-sm text-[#F4F3EE]">
										{formatPrice(item.price)}
									</span>

									{#if item.quantity > 1}
										<div class="inline-flex items-center border border-[#222220]">
											<button
												type="button"
												onclick={() => updateGarimpoQty(item.id, item.qty - 1)}
												class="w-6 h-6 text-xs text-[#8A8A84] hover:text-[#F4F3EE] cursor-pointer"
												aria-label="Diminuir quantidade"
											>
												-
											</button>
											<span class="font-mono-tech text-xs px-2 text-[#F4F3EE]">{item.qty}</span>
											<button
												type="button"
												onclick={() => updateGarimpoQty(item.id, item.qty + 1)}
												class="w-6 h-6 text-xs text-[#8A8A84] hover:text-[#F4F3EE] cursor-pointer"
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
				<div class="px-5 sm:px-6 pt-5 sm:pt-6 pb-safe-lg border-t border-[#222220] bg-[#060606] space-y-4 shrink-0">
					<div class="flex items-baseline justify-between">
						<span class="font-mono-tech text-xs uppercase tracking-[0.1em] text-[#8A8A84]">
							Total estimado
						</span>
						<span class="font-mono-tech text-lg font-semibold text-[#F4F3EE]">
							{formatPrice(total)}
						</span>
					</div>

					<a
						href={whatsappUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="w-full py-3.5 px-4 bg-[#F4F3EE] text-[#060606] hover:bg-white text-sm font-semibold tracking-tight flex items-center justify-center gap-2 transition-colors"
					>
						Enviar Lista pelo WhatsApp ↗
					</a>

					<div class="flex items-center justify-between text-xs text-[#5A5A55]">
						<span>Confirmação direta com a curadoria</span>
						<button
							type="button"
							onclick={clearGarimpo}
							class="font-mono-tech text-[11px] text-[#8A8A84] hover:text-[#E03E2D] underline underline-offset-4 cursor-pointer"
						>
							Limpar lista
						</button>
					</div>
				</div>
			{/if}
		</aside>
	</div>
{/if}
