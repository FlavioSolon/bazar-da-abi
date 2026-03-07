<script>
	import { cart, cartTotal, cartCount } from '$lib/stores/cartStore';
	import { createEventDispatcher } from 'svelte';
	import { fly, fade } from 'svelte/transition';

	export let open = false;

	const dispatch = createEventDispatcher();

	function close() {
		dispatch('close');
	}

	function formatPrice(val) {
		return `R$ ${Number(val).toFixed(2).replace('.', ',')}`;
	}

	const MIN_ORDER = 30;

	function buildWhatsAppMessage($cart, $cartTotal) {
		const items = $cart.items
			.map((i) => {
				const price = parseFloat(String(i.price).replace('R$', '').replace(',', '.').trim());
				return `• ${i.title} (x${i.qty}) — R$${(price * i.qty).toFixed(2).replace('.', ',')}`;
			})
			.join('\n');

		const delivery = $cart.deliveryOption === 'delivery' ? 'Entrega (+R$10,00)' : 'Retirar na loja';

		return encodeURIComponent(
			`Olá! Quero fazer um pedido na A Garagem 🛍️\n\n${items}\n\nForma de recebimento: ${delivery}\nTotal: ${formatPrice($cartTotal.total)}\n\nAinda estão disponíveis?`
		);
	}
</script>

{#if open}
	<!-- Backdrop -->
	<div
		class="fixed inset-0 z-[70] bg-black/50"
		transition:fade={{ duration: 200 }}
		on:click={close}
		role="button"
		tabindex="-1"
	/>

	<!-- Drawer -->
	<div
		class="fixed top-0 right-0 bottom-0 z-[80] w-full max-w-sm bg-white shadow-2xl flex flex-col"
		transition:fly={{ x: '100%', duration: 320, opacity: 1 }}
	>
		<!-- Header -->
		<div
			class="bg-[var(--color-deep-forest)] text-white px-5 py-4 flex items-center justify-between shrink-0"
		>
			<div class="flex items-center gap-2">
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-5 w-5"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
					/>
				</svg>
				<span class="font-bold text-lg">Carrinho</span>
				{#if $cartCount > 0}
					<span
						class="bg-[var(--color-sunset-orange)] text-white text-xs font-black w-5 h-5 rounded-full flex items-center justify-center"
					>
						{$cartCount}
					</span>
				{/if}
			</div>
			<button class="text-white/70 hover:text-white transition p-1" on:click={close}>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					class="h-6 w-6"
					fill="none"
					viewBox="0 0 24 24"
					stroke="currentColor"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2"
						d="M6 18L18 6M6 6l12 12"
					/>
				</svg>
			</button>
		</div>

		<!-- Items -->
		<div class="flex-1 overflow-y-auto px-4 py-4 space-y-3">
			{#if $cart.items.length === 0}
				<div
					class="flex flex-col items-center justify-center h-full text-center text-gray-400 gap-4"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-16 w-16 opacity-30"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="1.5"
							d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
						/>
					</svg>
					<p class="text-lg font-semibold">Carrinho vazio</p>
					<p class="text-sm">Adicione peças para continuar</p>
				</div>
			{:else}
				{#each $cart.items as item (item.id)}
					<div class="flex gap-3 bg-gray-50 rounded-xl p-3 items-start">
						{#if item.image_1}
							<img
								src={item.image_1}
								alt={item.title}
								class="w-16 h-16 object-cover rounded-lg shrink-0"
							/>
						{:else}
							<div
								class="w-16 h-16 bg-gray-200 rounded-lg shrink-0 flex items-center justify-center text-gray-400 text-xs"
							>
								Sem img
							</div>
						{/if}
						<div class="flex-1 min-w-0">
							<p class="font-bold text-[var(--color-deep-forest)] text-sm truncate">{item.title}</p>
							<p class="text-[var(--color-sunset-orange)] font-bold text-sm">{item.price}</p>
							<div class="flex items-center gap-2 mt-1">
								<button
									class="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center font-bold text-gray-700 hover:bg-gray-300 transition"
									on:click={() => cart.updateQty(item.id, item.qty - 1)}>-</button
								>
								<span class="text-sm font-bold text-[var(--color-deep-forest)] w-4 text-center"
									>{item.qty}</span
								>
								<button
									class="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center font-bold text-gray-700 hover:bg-gray-300 transition"
									on:click={() => cart.updateQty(item.id, item.qty + 1)}>+</button
								>
							</div>
						</div>
						<button
							class="text-gray-300 hover:text-red-400 transition p-1 shrink-0"
							on:click={() => cart.removeItem(item.id)}
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								class="h-4 w-4"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M6 18L18 6M6 6l12 12"
								/>
							</svg>
						</button>
					</div>
				{/each}
			{/if}
		</div>

		<!-- Footer -->
		{#if $cart.items.length > 0}
			<div class="shrink-0 border-t border-gray-100 px-4 py-4 space-y-3 bg-white">
				<!-- Delivery toggle -->
				<div>
					<p class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Entrega</p>
					<div class="grid grid-cols-2 gap-2">
						{#each [{ value: 'pickup', label: '🛍️ Retirar', sub: 'Grátis' }, { value: 'delivery', label: '🛵 Entrega', sub: '+R$10' }] as opt}
							<button
								class="py-2 rounded-xl border-2 text-xs font-bold transition-all
									{$cart.deliveryOption === opt.value
									? 'border-[var(--color-deep-forest)] bg-[var(--color-deep-forest)]/5 text-[var(--color-deep-forest)]'
									: 'border-gray-200 text-gray-500'}"
								on:click={() => cart.setDelivery(opt.value)}
							>
								{opt.label}<br /><span class="font-normal opacity-70">{opt.sub}</span>
							</button>
						{/each}
					</div>
				</div>

				<!-- Totals -->
				<div class="bg-gray-50 rounded-xl p-3 space-y-1 text-sm">
					<div class="flex justify-between text-gray-600">
						<span>Subtotal</span>
						<span>{formatPrice($cartTotal.itemsTotal)}</span>
					</div>
					{#if $cartTotal.deliveryFee > 0}
						<div class="flex justify-between text-gray-600">
							<span>Entrega</span>
							<span>+{formatPrice($cartTotal.deliveryFee)}</span>
						</div>
					{/if}
					<div
						class="flex justify-between font-black text-[var(--color-deep-forest)] text-base border-t border-gray-200 pt-1"
					>
						<span>Total</span>
						<span>{formatPrice($cartTotal.total)}</span>
					</div>
				</div>

				<!-- Min order warning -->
				{#if $cartTotal.itemsTotal < MIN_ORDER}
					<div
						class="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-amber-700 text-xs font-semibold"
					>
						<span>⚠️</span>
						<span
							>Pedido mínimo de R$30. Adicione mais {formatPrice(
								MIN_ORDER - $cartTotal.itemsTotal
							)}.</span
						>
					</div>
				{/if}

				<!-- WhatsApp checkout -->
				<a
					href={$cartTotal.itemsTotal >= MIN_ORDER
						? `https://wa.me/5592981496477?text=${buildWhatsAppMessage($cart, $cartTotal)}`
						: undefined}
					target="_blank"
					rel="noopener noreferrer"
					class="w-full py-4 rounded-2xl font-black text-lg flex items-center justify-center gap-2 transition-all shadow-lg
						{$cartTotal.itemsTotal >= MIN_ORDER
						? 'bg-green-500 hover:bg-green-600 text-white active:scale-95'
						: 'bg-gray-200 text-gray-400 cursor-not-allowed pointer-events-none'}"
					aria-disabled={$cartTotal.itemsTotal < MIN_ORDER}
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-5 w-5"
						viewBox="0 0 24 24"
						fill="currentColor"
					>
						<path
							d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"
						/>
					</svg>
					Finalizar via WhatsApp
				</a>

				<!-- AbacatePay standby -->
				<button
					class="w-full py-3 rounded-2xl border-2 border-dashed border-gray-200 text-gray-400 font-bold text-sm flex items-center justify-center gap-2 cursor-not-allowed"
					disabled
				>
					🥑 AbacatePay — Em breve
				</button>
			</div>
		{/if}
	</div>
{/if}
