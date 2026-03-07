<script>
	import { cart } from '$lib/stores/cartStore';
	import { createEventDispatcher, onMount, onDestroy } from 'svelte';
	import { fly, fade } from 'svelte/transition';
	import { spring } from 'svelte/motion';

	export let product = null;

	const dispatch = createEventDispatcher();

	let currentImage = 0;
	let deliveryOption = 'pickup';
	let added = false;
	let copiedLink = false;

	$: images = product ? [product.image_1, product.image_2, product.image_3].filter(Boolean) : [];

	$: if (product) {
		currentImage = 0;
		added = false;
	}

	function close() {
		dispatch('close');
	}

	function addToCart() {
		cart.addItem({ ...product, selectedDelivery: deliveryOption });
		added = true;
		setTimeout(() => {
			added = false;
			close();
		}, 1200);
	}

	function formatPrice(price) {
		const num = parseFloat(String(price).replace('R$', '').replace(',', '.').trim());
		if (isNaN(num)) return price;
		return `R$ ${num.toFixed(2).replace('.', ',')}`;
	}

	async function shareProduct() {
		if (copiedLink) return;
		const url = `${window.location.origin}?p=${product.id}`;
		const shareData = {
			title: `A Garagem | ${product.title}`,
			text: `Olha essa peça na Garagem: ${product.title} por ${formatPrice(product.price)}!`,
			url: url
		};
		if (navigator.share) {
			try {
				await navigator.share(shareData);
			} catch (err) {
				console.log('Error sharing:', err);
			}
		} else {
			try {
				await navigator.clipboard.writeText(url);
				copiedLink = true;
				setTimeout(() => (copiedLink = false), 2500);
			} catch (err) {
				console.error('Copy failed', err);
			}
		}
	}

	// Swipe-to-close gesture
	let startY = 0;
	let sheetEl;
	let translateY = spring(0, { stiffness: 0.2, damping: 0.8 });

	function onTouchStart(e) {
		startY = e.touches[0].clientY;
	}

	function onTouchMove(e) {
		const delta = e.touches[0].clientY - startY;
		if (delta > 0) $translateY = delta;
	}

	function onTouchEnd() {
		if ($translateY > 120) {
			close();
		}
		$translateY = 0;
	}

	// Keyboard close
	function onKeydown(e) {
		if (e.key === 'Escape') close();
	}

	onMount(() => window.addEventListener('keydown', onKeydown));
	onDestroy(() => window.removeEventListener('keydown', onKeydown));

	const deliveryOptions = [
		{ value: 'pickup', label: '🛍️ Retirar na loja', sublabel: 'Grátis' },
		{ value: 'delivery', label: '🛵 Entrega', sublabel: '+R$ 10,00' }
	];
</script>

<!-- Backdrop -->
<div
	class="fixed inset-0 z-[80] bg-black/60"
	style="-webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px);"
	transition:fade={{ duration: 200 }}
	on:click={close}
	role="button"
	tabindex="-1"
	aria-label="Fechar"
/>

<!-- Wrapper to handle desktop centering vs mobile bottom sheet -->
<div class="fixed inset-0 z-[90] flex items-end sm:items-center justify-center pointer-events-none">
	<!-- Bottom Sheet / Modal -->
	<div
		bind:this={sheetEl}
		class="bg-white w-full sm:w-[500px] sm:max-w-[90vw] rounded-t-3xl sm:rounded-3xl shadow-[0_-10px_40px_rgba(0,0,0,0.2)] sm:shadow-2xl max-h-[92vh] sm:max-h-[90vh] overflow-y-auto pointer-events-auto flex flex-col"
		style="transform: translateY({$translateY > 0 ? $translateY : 0}px)"
		transition:fly={{ y: '100%', duration: 380, opacity: 1 }}
		on:touchstart={onTouchStart}
		on:touchmove={onTouchMove}
		on:touchend={onTouchEnd}
		role="dialog"
		aria-modal="true"
	>
		<!-- Swipe handle (mobile only) -->
		<div class="sm:hidden flex justify-center pt-3 pb-1 sticky top-0 bg-white z-10">
			<div class="w-12 h-1.5 bg-gray-200 rounded-full" />
		</div>
		<button
			class="absolute top-3 right-4 text-gray-400 hover:text-gray-600 transition p-2"
			on:click={close}
			aria-label="Fechar"
		>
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

		{#if product}
			<div class="px-4 pb-8">
				<!-- Image Carousel -->
				{#if images.length > 0}
					<div class="relative aspect-[4/5] bg-gray-100 rounded-2xl overflow-hidden mb-4">
						{#each images as img, i}
							{#if i === currentImage}
								<img
									src={img}
									alt={product.title}
									class="absolute inset-0 w-full h-full object-cover"
									transition:fade={{ duration: 200 }}
								/>
							{/if}
						{/each}

						<!-- Arrows -->
						{#if images.length > 1}
							<button
								class="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/80 flex items-center justify-center shadow"
								on:click={() => (currentImage = (currentImage - 1 + images.length) % images.length)}
							>
								<svg
									xmlns="http://www.w3.org/2000/svg"
									class="h-5 w-5 text-gray-700"
									fill="none"
									viewBox="0 0 24 24"
									stroke="currentColor"
								>
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										d="M15 19l-7-7 7-7"
									/>
								</svg>
							</button>
							<button
								class="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/80 flex items-center justify-center shadow"
								on:click={() => (currentImage = (currentImage + 1) % images.length)}
							>
								<svg
									xmlns="http://www.w3.org/2000/svg"
									class="h-5 w-5 text-gray-700"
									fill="none"
									viewBox="0 0 24 24"
									stroke="currentColor"
								>
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										d="M9 5l7 7-7 7"
									/>
								</svg>
							</button>

							<!-- Dots -->
							<div class="absolute bottom-3 left-0 right-0 flex justify-center gap-1.5">
								{#each images as _, i}
									<button
										class="w-2 h-2 rounded-full transition-all {i === currentImage
											? 'bg-white scale-125'
											: 'bg-white/50'}"
										on:click={() => (currentImage = i)}
									/>
								{/each}
							</div>
						{/if}
					</div>
				{/if}

				<!-- Category badge -->
				<div class="mb-2">
					<span
						class="text-xs font-bold uppercase tracking-wider bg-[var(--color-cream)] text-[var(--color-deep-forest)] px-3 py-1 rounded-full"
					>
						{product.category}
					</span>
				</div>

				<!-- Title & Price -->
				<h2
					class="text-[var(--color-deep-forest)] text-2xl font-bold leading-tight mb-1"
					style="font-family: var(--font-body)"
				>
					{product.title}
				</h2>
				<p class="text-[var(--color-sunset-orange)] text-3xl font-black mb-4">
					{formatPrice(product.price)}
				</p>

				<!-- Description -->
				{#if product.description}
					<p class="text-gray-600 text-sm leading-relaxed mb-4 bg-gray-50 rounded-xl p-3">
						{product.description}
					</p>
				{/if}

				<!-- Details chips -->
				{#if product.size || product.color || product.width || product.length_cm}
					<div class="flex flex-wrap gap-2 mb-5">
						{#if product.size}
							<span
								class="text-xs bg-[var(--color-deep-forest)]/10 text-[var(--color-deep-forest)] px-3 py-1.5 rounded-lg font-semibold"
							>
								Tamanho: {product.size}
							</span>
						{/if}
						{#if product.color}
							<span
								class="text-xs bg-[var(--color-deep-forest)]/10 text-[var(--color-deep-forest)] px-3 py-1.5 rounded-lg font-semibold"
							>
								Cor: {product.color}
							</span>
						{/if}
						{#if product.width}
							<span
								class="text-xs bg-[var(--color-deep-forest)]/10 text-[var(--color-deep-forest)] px-3 py-1.5 rounded-lg font-semibold"
							>
								Largura: {product.width}
							</span>
						{/if}
						{#if product.length_cm}
							<span
								class="text-xs bg-[var(--color-deep-forest)]/10 text-[var(--color-deep-forest)] px-3 py-1.5 rounded-lg font-semibold"
							>
								Comprimento: {product.length_cm}
							</span>
						{/if}
					</div>
				{/if}

				<!-- Delivery Option -->
				<div class="mb-5">
					<p class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
						Forma de recebimento
					</p>
					<div class="grid grid-cols-2 gap-2">
						{#each deliveryOptions as opt}
							<button
								class="flex flex-col items-center justify-center py-3 px-2 rounded-xl border-2 transition-all text-sm font-bold
								{deliveryOption === opt.value
									? 'border-[var(--color-deep-forest)] bg-[var(--color-deep-forest)]/5 text-[var(--color-deep-forest)]'
									: 'border-gray-200 text-gray-500 hover:border-gray-300'}"
								on:click={() => (deliveryOption = opt.value)}
							>
								<span class="text-base mb-0.5">{opt.label}</span>
								<span class="text-xs font-normal opacity-70">{opt.sublabel}</span>
							</button>
						{/each}
					</div>
				</div>

				<!-- Actions -->
				<div class="flex gap-3 mt-2">
					<button
						class="flex flex-col items-center justify-center bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-2xl w-16 transition-colors shadow-sm"
						on:click={shareProduct}
						aria-label="Compartilhar produto"
						title="Compartilhar produto"
					>
						{#if copiedLink}
							<span class="text-green-600 text-[10px] font-bold mt-1">Copiado</span>
						{:else}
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
									d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"
								/>
							</svg>
						{/if}
					</button>

					<!-- Add to Cart Button -->
					<button
						class="flex-1 py-4 rounded-2xl text-white font-black text-lg transition-all duration-300 shadow-lg
						{added
							? 'bg-green-500 scale-95'
							: 'bg-[var(--color-deep-forest)] hover:bg-[var(--color-sunset-orange)] active:scale-95'}"
						on:click={addToCart}
					>
						{#if added}
							✅ Adicionado!
						{:else}
							Comprar
						{/if}
					</button>
				</div>

				<!-- Minimum notice -->
				<p class="text-center text-xs text-gray-400 mt-3">Pedido mínimo de R$30</p>
			</div>
		{/if}
	</div>
</div>
