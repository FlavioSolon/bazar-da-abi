<script>
	import Footer from '$lib/components/Footer.svelte';
	import Carousel from '$lib/components/Carousel.svelte';
	import ProductModal from '$lib/components/ProductModal.svelte';
	import CartDrawer from '$lib/components/CartDrawer.svelte';
	import { cart, cartCount } from '$lib/stores/cartStore';
	import { fly, fade, slide } from 'svelte/transition';
	import { tick, onMount } from 'svelte';

	export let data;

	// ── Categories ──────────────────────────────────────────────────────────────
	const categories = [
		'Todos',
		'Peças novas',
		'Calçados novos',
		'Coisas de casa',
		'Bolsas crochet',
		'Peças masculinas',
		'Peças unissex',
		'Acessórios',
		'Bonés',
		'Croppeds',
		'Regatas',
		'Camisas',
		'Camisas sociais',
		'Calças',
		'Bermudas',
		'Shorts',
		'Calçados',
		'Importados 🇺🇸',
		'Vestidos românticos',
		'Vestidos festa',
		'Casacos',
		'Academia',
		'Bolsas'
	];

	// ── Shirt sizes / shoe sizes ─────────────────────────────────────────────────
	const shirtSizes = ['PP', 'P', 'M', 'G', 'GG', 'XGG'];
	const shoeSizes = ['33', '34', '35', '36', '37', '38', '39', '40', '41', '42', '43', '44'];

	const isShoeCategory = (cat) => cat === 'Calçados';

	// ── State ────────────────────────────────────────────────────────────────────
	let activeFilter = 'Todos';
	let sizeFilter = '';
	let minPrice = 0;
	let maxPrice = 0; // 0 = no max
	let sortBy = 'newest';
	let showFiltersMobile = false;
	let selectedProduct = null;
	let cartOpen = false;
	let searchQuery = '';
	let catSearch = '';

	$: allPrices = data.products
		.map((p) => parseFloat(String(p.price).replace('R$', '').replace(',', '.').trim()))
		.filter((n) => !isNaN(n));
	$: globalMax = allPrices.length ? Math.ceil(Math.max(...allPrices)) : 500;

	// ── Reactive filter chain ────────────────────────────────────────────────────
	$: filteredProducts = data.products.filter((p) => {
		if (activeFilter !== 'Todos' && p.category !== activeFilter) return false;
		if (searchQuery.trim() && !p.title.toLowerCase().includes(searchQuery.toLowerCase()))
			return false;
		if (sizeFilter && p.size !== sizeFilter) return false;
		if (maxPrice > 0) {
			const price = parseFloat(String(p.price).replace('R$', '').replace(',', '.').trim());
			if (!isNaN(price) && price > maxPrice) return false;
		}
		return true;
	});

	$: sortedProducts = [...filteredProducts].sort((a, b) => {
		if (sortBy === 'price-asc') {
			return (
				parseFloat(String(a.price).replace('R$', '').replace(',', '.').trim()) -
				parseFloat(String(b.price).replace('R$', '').replace(',', '.').trim())
			);
		} else if (sortBy === 'price-desc') {
			return (
				parseFloat(String(b.price).replace('R$', '').replace(',', '.').trim()) -
				parseFloat(String(a.price).replace('R$', '').replace(',', '.').trim())
			);
		}
		const posA = a.position !== null && a.position !== undefined ? a.position : 999999;
		const posB = b.position !== null && b.position !== undefined ? b.position : 999999;
		if (posA !== posB) return posA - posB;
		return b.id - a.id;
	});

	$: if (activeFilter || sizeFilter || sortBy) sizeFilter = '';

	// Check whether current category has shoe sizes
	$: currentSizes = isShoeCategory(activeFilter) ? shoeSizes : shirtSizes;
	$: visibleCategories = categories.filter((c) =>
		c.toLowerCase().includes(catSearch.toLowerCase())
	);

	function openProduct(p) {
		selectedProduct = p;
	}

	function closeProduct() {
		selectedProduct = null;
	}

	function formatPrice(price) {
		const n = parseFloat(String(price).replace('R$', '').replace(',', '.').trim());
		return isNaN(n) ? price : `R$ ${n.toFixed(2).replace('.', ',')}`;
	}

	function handleKeydown(e, product) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			openProduct(product);
		}
	}

	onMount(() => {
		if (data.selectedProduct) {
			selectedProduct = data.selectedProduct;
		}
	});
</script>

<svelte:head>
	{#if data.selectedProduct}
		{@const p = data.selectedProduct}
		{@const price = formatPrice(p.price)}
		<title>{p.title} - {price} | A Garagem</title>
		<meta
			name="description"
			content="{p.description ||
				'Confira esta peça única no Bazar A Garagem!'} - Apenas {price} em {p.category}."
		/>
		<meta property="og:title" content="{p.title} - {price}" />
		<meta
			property="og:description"
			content="{p.description ||
				'Peças únicas, estilo sem filtro.'} Categoria: {p.category}. Garanta já!"
		/>
		<meta property="og:image" content={p.image_1} />
		<meta property="og:url" content="https://dainty-phoenix-b84aac.netlify.app/?p={p.id}" />
		<meta property="og:type" content="product" />
	{:else}
		<title>A Garagem | Bazar Online</title>
		<meta
			name="description"
			content="A Garagem — Peças únicas, estilo sem filtro. Bazar online em Manaus."
		/>
		<meta property="og:type" content="website" />
		<meta property="og:title" content="A Garagem | Bazar Online" />
		<meta property="og:description" content="Peças únicas, estilo sem filtro." />
		<meta property="og:site_name" content="A Garagem" />
	{/if}
</svelte:head>

<div class="flex flex-col min-h-screen bg-[#f7f5f2]">
	<!-- ── Sticky Top Bar ──────────────────────────────────────────────────── -->
	<header
		class="sticky top-0 z-50 bg-[var(--color-deep-forest)] text-white shadow-lg shrink-0"
		style="-webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px);"
	>
		<div class="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
			<!-- Logo / Brand -->
			<div>
				<span class="font-display text-2xl tracking-tight text-[var(--color-cream)]">
					A Garagem
				</span>
				<span class="hidden sm:inline text-xs text-white/50 ml-2 font-body">Bazar Online</span>
			</div>

			<!-- Actions -->
			<div class="flex items-center gap-2">
				<!-- Cart -->
				<button
					class="relative p-2 rounded-full hover:bg-white/10 transition"
					on:click={() => (cartOpen = true)}
					aria-label="Abrir carrinho"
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
							d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
						/>
					</svg>
					{#if $cartCount > 0}
						<span
							class="absolute -top-0.5 -right-0.5 bg-[var(--color-sunset-orange)] text-white text-[10px] font-black w-4.5 h-4.5 rounded-full flex items-center justify-center leading-none px-1 shadow-md"
							in:fly={{ y: -4, duration: 200 }}
						>
							{$cartCount}
						</span>
					{/if}
				</button>
			</div>
		</div>
	</header>

	<!-- ── Intro Section ───────────────────────────────────────────────────── -->
	<section class="bg-white border-b border-gray-100 py-12">
		<div class="max-w-6xl mx-auto px-6">
			<div class="flex flex-col md:flex-row items-center gap-8 md:gap-12">
				<!-- Standby photo space -->
				<div
					class="w-full md:w-1/2 aspect-[4/3] bg-gray-50 rounded-3xl border-2 border-dashed border-gray-200 flex items-center justify-center text-gray-300 text-sm font-medium"
				>
					[ Espaço para Foto - Standby ]
				</div>
				<div class="w-full md:w-1/2 text-center md:text-left">
					<h2 class="font-display text-3xl text-[var(--color-deep-forest)] mb-6 leading-tight">
						Bem-vindo ao nosso Bazar!
					</h2>
					<p class="text-gray-600 font-body text-lg leading-relaxed mb-6">
						Esse bazar oferece oportunidades de garimpo barato com foco em gerar renda para vidas
						missionárias no Amazonas.
					</p>
					<p class="text-gray-600 font-body text-lg leading-relaxed">
						Promovendo também a sustentabilidade e deixando a moda circular.
						<span class="block mt-4 font-bold text-[var(--color-sunset-orange)]">
							Pode entrar, fique à vontade 🙂
						</span>
					</p>
				</div>
			</div>
		</div>
	</section>

	<!-- Main Content Area -->
	<div class="flex-1 w-full max-w-7xl mx-auto px-4 py-6 flex flex-col lg:flex-row gap-8">
		<!-- ── Mobile Filter Button ────────────────────────────────────────────── -->
		<div class="lg:hidden w-full sticky top-[68px] z-40 bg-[#f7f5f2] pt-2 pb-4">
			<button
				class="w-full bg-[var(--color-deep-forest)] text-white font-bold py-3 px-4 rounded-xl shadow-lg flex items-center justify-center gap-2 transition hover:bg-[var(--color-sunset-orange)]"
				on:click={() => (showFiltersMobile = !showFiltersMobile)}
			>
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
						d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2a1 1 0 01-.293.707L13 13.414V19a1 1 0 01-.553.894l-4 2A1 1 0 017 21v-7.586L3.293 6.707A1 1 0 013 6V4z"
					/>
				</svg>
				{showFiltersMobile ? 'Fechar Filtros e Categorias' : 'Filtros e Categorias'}
				{#if activeFilter !== 'Todos' || sizeFilter || searchQuery}
					<span class="bg-[var(--color-sunset-orange)] w-2.5 h-2.5 rounded-full ml-1"></span>
				{/if}
			</button>

			{#if showFiltersMobile}
				<div class="bg-white rounded-xl shadow-lg mt-3 p-4 border border-gray-100" transition:slide>
					<!-- Search -->
					<div class="relative mb-5">
						<input
							type="text"
							bind:value={searchQuery}
							placeholder="Buscar peças..."
							class="w-full bg-gray-50 text-gray-800 placeholder-gray-400 rounded-lg px-4 py-3 text-sm border border-gray-200 focus:outline-none focus:border-[var(--color-deep-forest)] transition"
						/>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							class="h-4 w-4 text-gray-400 absolute right-4 top-1/2 -translate-y-1/2"
							fill="none"
							viewBox="0 0 24 24"
							stroke="currentColor"
						>
							<path
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
							/>
						</svg>
					</div>

					<!-- Sorting -->
					<div class="mb-5">
						<p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">
							Ordenar
						</p>
						<select
							bind:value={sortBy}
							class="w-full bg-white border border-gray-200 text-gray-700 text-sm font-bold rounded-lg px-3 py-2.5 focus:outline-none focus:border-[var(--color-deep-forest)]"
						>
							<option value="newest">Destaques</option>
							<option value="price-asc">Menor preço</option>
							<option value="price-desc">Maior preço</option>
						</select>
					</div>

					<!-- Categories -->
					<div class="mb-5">
						<div class="flex items-center justify-between mb-2">
							<p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
								Categorias
							</p>
						</div>
						<input
							type="text"
							bind:value={catSearch}
							placeholder="Buscar categoria..."
							class="w-full bg-gray-50 text-gray-800 placeholder-gray-400 rounded-lg px-3 py-2 text-xs border border-gray-200 focus:outline-none focus:border-[var(--color-deep-forest)] transition mb-3"
						/>
						<div class="flex flex-wrap gap-2 max-h-[40vh] overflow-y-auto scrollbar-thin pb-2">
							{#each visibleCategories as cat}
								<button
									class="px-3 py-1.5 rounded-lg text-xs font-bold border transition-all
										{activeFilter === cat
										? 'bg-[var(--color-deep-forest)] text-white border-[var(--color-deep-forest)]'
										: 'bg-white text-gray-600 border-gray-200'}"
									on:click={() => {
										activeFilter = cat;
										sizeFilter = '';
									}}
								>
									{cat}
								</button>
							{/each}
						</div>
					</div>

					<!-- Size Filter -->
					{#if activeFilter !== 'Todos'}
						<div>
							<p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2">
								Tamanho
							</p>
							<div class="flex flex-wrap gap-2">
								{#each currentSizes as sz}
									<button
										class="px-3 py-1.5 rounded-lg text-xs font-bold border transition-all
											{sizeFilter === sz
											? 'bg-[var(--color-sunset-orange)] text-white border-[var(--color-sunset-orange)] text-white shadow-sm'
											: 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}"
										on:click={() => (sizeFilter = sizeFilter === sz ? '' : sz)}
									>
										{sz}
									</button>
								{/each}
							</div>
						</div>
					{/if}

					<button
						class="w-full bg-gray-100 text-gray-600 font-bold py-2 mt-6 rounded-lg hover:bg-gray-200 transition text-sm"
						on:click={() => (showFiltersMobile = false)}>Ocultar</button
					>
				</div>
			{/if}
		</div>

		<!-- ── Desktop Sidebar Filters ──────────────────────────────────────── -->
		<aside class="hidden lg:block w-64 shrink-0">
			<div class="sticky top-[100px]">
				<!-- Search -->
				<div class="relative mb-8">
					<input
						type="text"
						bind:value={searchQuery}
						placeholder="Buscar peças..."
						class="w-full bg-white text-gray-800 placeholder-gray-400 rounded-xl shadow-sm px-4 py-3 text-sm border border-transparent focus:outline-none focus:border-[var(--color-deep-forest)] focus:ring-2 focus:ring-[var(--color-deep-forest)]/10 transition"
					/>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-4 w-4 text-gray-400 absolute right-4 top-1/2 -translate-y-1/2"
						fill="none"
						viewBox="0 0 24 24"
						stroke="currentColor"
					>
						<path
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="2"
							d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
						/>
					</svg>
				</div>

				<!-- Sorting -->
				<div class="bg-white rounded-2xl shadow-sm p-5 mb-6 border border-gray-50">
					<p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Ordenar</p>
					<select
						bind:value={sortBy}
						class="w-full bg-gray-50 border border-gray-200 text-gray-700 text-sm font-bold rounded-lg px-3 py-2.5 focus:outline-none focus:border-[var(--color-deep-forest)] cursor-pointer"
					>
						<option value="newest">Destaques</option>
						<option value="price-asc">Menor preço</option>
						<option value="price-desc">Maior preço</option>
					</select>
				</div>

				<!-- Categories list -->
				<div
					class="bg-white rounded-2xl shadow-sm p-4 border border-gray-50 h-[45vh] flex flex-col"
				>
					<p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2 px-2">
						Categorias
					</p>
					<input
						type="text"
						bind:value={catSearch}
						placeholder="Buscar categoria..."
						class="w-full bg-gray-50 text-gray-800 placeholder-gray-400 rounded-lg px-3 py-2 text-xs border border-gray-200 focus:outline-none focus:border-[var(--color-deep-forest)] transition mb-3"
					/>
					<ul class="space-y-1 overflow-y-auto scrollbar-thin flex-1">
						{#each visibleCategories as cat}
							<li>
								<button
									class="w-full text-left px-3 py-2 rounded-lg text-sm font-bold transition-colors
										{activeFilter === cat
										? 'bg-[var(--color-deep-forest)] text-white'
										: 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'}"
									on:click={() => {
										activeFilter = cat;
										sizeFilter = '';
									}}
								>
									{cat}
								</button>
							</li>
						{/each}
					</ul>
				</div>

				<!-- Desktop Size Filter -->
				{#if activeFilter !== 'Todos'}
					<div
						class="bg-white rounded-2xl shadow-sm p-5 mt-6 border border-gray-50"
						transition:slide
					>
						<p class="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">
							Filtrar Tamanho
						</p>
						<div class="flex flex-wrap gap-2">
							{#each currentSizes as sz}
								<button
									class="px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all
										{sizeFilter === sz
										? 'bg-[var(--color-sunset-orange)] text-white border-[var(--color-sunset-orange)] shadow-sm'
										: 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}"
									on:click={() => (sizeFilter = sizeFilter === sz ? '' : sz)}
								>
									{sz}
								</button>
							{/each}
						</div>
					</div>
				{/if}
			</div>
		</aside>

		<!-- ── Product Grid ────────────────────────────────────────────────────── -->
		<main class="flex-1 w-full">
			<div class="mb-4 flex items-center justify-between">
				<h1 class="text-xl font-display text-[var(--color-deep-forest)]">
					{activeFilter === 'Todos' ? 'Todas as Peças' : activeFilter}
					{#if searchQuery}<span class="text-gray-400 text-sm ml-2">buscando "{searchQuery}"</span
						>{/if}
				</h1>
				<span class="text-xs font-bold text-gray-400 bg-gray-200 px-2.5 py-1 rounded-full"
					>{sortedProducts.length} peças</span
				>
			</div>

			{#if sortedProducts.length > 0}
				<div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
					{#each sortedProducts as product, i (product.id)}
						<div
							role="button"
							tabindex="0"
							class="group bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 text-left active:scale-[0.98] flex flex-col focus:outline-none focus:ring-2 focus:ring-[var(--color-sunset-orange)]"
							on:click={() => openProduct(product)}
							on:keydown={(e) => handleKeydown(e, product)}
							in:fly={{ y: 20, duration: 300, delay: Math.min(i * 30, 300) }}
						>
							<!-- Image Container -->
							<div class="relative aspect-[3/4] bg-gray-100 overflow-hidden">
								<Carousel
									images={[product.image_1, product.image_2, product.image_3].filter(Boolean)}
									alt={product.title}
								/>
								<!-- Touch overlay so Carousel clicks pass through if we want them to, or we intercept top level. 
									Since Carousel has buttons inside, we wrapped the card in div role="button" above. -->
								<div class="absolute inset-x-0 bottom-0 h-10 -z-10" />
								<!-- spacer padding -->

								<!-- Category badge -->
								<span
									class="absolute top-2 left-2 pointer-events-none bg-black/60 text-white text-[10px] font-bold px-2 py-0.5 rounded-full backdrop-blur-sm"
								>
									{product.category}
								</span>
								<!-- New badge -->
								{#if product.category === 'Novos'}
									<span
										class="absolute top-2 right-2 pointer-events-none bg-[var(--color-sunset-orange)] text-white text-[10px] font-bold px-2 py-0.5 rounded-full"
									>
										✨ Novo
									</span>
								{/if}
								<!-- Sold overlay -->
								{#if !product.is_visible || product.quantity <= 0}
									<div
										class="absolute inset-0 bg-black/60 flex items-center justify-center pointer-events-none z-10"
									>
										<span
											class="text-white font-black text-sm border-2 border-white rounded-xl px-3 py-1 rotate-[-10deg] shadow-[0_0_15px_rgba(0,0,0,0.5)] bg-black/40 backdrop-blur-sm"
											>ESGOTADO</span
										>
									</div>
								{/if}
							</div>

							<!-- Info -->
							<div class="p-3 sm:p-4 flex flex-col flex-1 pointer-events-none">
								<p
									class="text-[var(--color-deep-forest)] font-bold text-sm leading-tight line-clamp-2 flex-1"
								>
									{product.title}
								</p>
								<div class="mt-3 flex items-center justify-between">
									<span class="text-[var(--color-sunset-orange)] font-black text-base">
										{formatPrice(product.price)}
									</span>
									<span
										class="text-white text-xs font-bold bg-[var(--color-deep-forest)] group-hover:bg-[var(--color-sunset-orange)] transition-colors px-3 py-1 rounded-full shadow-sm"
									>
										Acessar
									</span>
								</div>
							</div>
						</div>
					{/each}
				</div>
			{:else}
				<div
					class="flex flex-col items-center justify-center py-24 text-center bg-white rounded-3xl shadow-sm border border-gray-50 h-full"
					in:fade
				>
					<div class="text-6xl mb-4">🛍️</div>
					<h3 class="text-xl font-bold text-gray-700 mb-2">Nenhuma peça encontrada</h3>
					<p class="text-gray-400 text-sm mb-6 max-w-xs mx-auto">
						Tente outro filtro, limpe a busca ou escolha uma categoria diferente.
					</p>
					<button
						class="bg-[var(--color-deep-forest)] text-white px-8 py-3 rounded-xl font-bold text-sm hover:bg-[var(--color-sunset-orange)] transition-colors shadow"
						on:click={() => {
							activeFilter = 'Todos';
							sizeFilter = '';
							searchQuery = '';
						}}
					>
						Limpar filtros
					</button>
				</div>
			{/if}
		</main>
	</div>

	<!-- Spacer to push footer to bottom if content is small -->
	<div class="mt-auto"></div>
	<Footer />
</div>

<!-- ── Product Modal ────────────────────────────────────────────────────── -->
{#if selectedProduct}
	<ProductModal product={selectedProduct} on:close={closeProduct} />
{/if}

<!-- ── Cart Drawer ──────────────────────────────────────────────────────── -->
<CartDrawer open={cartOpen} on:close={() => (cartOpen = false)} />

<style>
	.scrollbar-hide::-webkit-scrollbar {
		display: none;
	}
	.scrollbar-hide {
		-ms-overflow-style: none;
		scrollbar-width: none;
	}

	.scrollbar-thin::-webkit-scrollbar {
		width: 6px;
	}
	.scrollbar-thin::-webkit-scrollbar-track {
		background: transparent;
	}
	.scrollbar-thin::-webkit-scrollbar-thumb {
		background-color: #e5e7eb;
		border-radius: 20px;
	}

	.line-clamp-2 {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
</style>
