<script lang="ts">
	import type { GarimpoItem, Product } from '../../lib/catalog';
	import {
		formatIndex,
		formatPrice,
		getAvailableCategories,
		getDisplayCategory,
		getSizesForCategory,
		isProductAvailable,
		matchesCategory,
		parsePrice
	} from '../../lib/catalog';
	import { buildProductAlt } from '../../lib/seo';
	import {
		DEFAULT_STORE_SETTINGS,
		isProductReserved,
		type PublicStoreSettings
	} from '../../lib/checkout';
	import { addToGarimpo, garimpoItems, isInGarimpoList, removeFromGarimpo } from '../../stores/garimpo';
	import { onMount, untrack } from 'svelte';
	import type { HomeBannerConfig } from '../../lib/siteConfig';
	import HomeBanner from '../editorial/HomeBanner.svelte';
	import CategoryRail from './CategoryRail.svelte';
	import ProductBottomSheet from './ProductBottomSheet.svelte';

	interface InitialParams {
		categoria?: string;
		q?: string;
		tamanho?: string;
		precoMax?: number;
		ordem?: string;
		view?: string;
	}

	interface Props {
		products?: Product[];
		managedCategories?: string[];
		homeBanner?: HomeBannerConfig | null;
		storeSettings?: PublicStoreSettings;
		initialParams?: InitialParams;
		dbError?: string | null;
	}

	let {
		products = [],
		managedCategories = [],
		homeBanner = null,
		storeSettings = DEFAULT_STORE_SETTINGS,
		initialParams = {},
		dbError = null
	}: Props = $props();

	let activeCategory = $state(untrack(() => initialParams.categoria || 'Todos'));
	let searchQuery = $state(untrack(() => initialParams.q || ''));
	let sizeFilter = $state(untrack(() => initialParams.tamanho || ''));
	let maxPrice = $state(
		untrack(() => (initialParams.precoMax && initialParams.precoMax > 0 ? initialParams.precoMax : 0))
	);
	let sortBy = $state(
		untrack(() =>
			initialParams.ordem === 'price-asc' || initialParams.ordem === 'price-desc'
				? initialParams.ordem
				: 'newest'
		)
	);
	type ViewMode = 'mosaico' | 'grade' | 'indice';
	const VIEW_STORAGE_KEY = 'agaragem_catalog_view';

	function parseViewMode(val?: string | null): ViewMode | null {
		if (val === 'mosaico' || val === 'grade' || val === 'indice') return val;
		return null;
	}

	const initialExplicitView = untrack(() => parseViewMode(initialParams.view));
	let viewMode = $state<ViewMode>(initialExplicitView ?? 'grade');
	let hasExplicitViewPreference = $state(Boolean(initialExplicitView));

	let filtersOpen = $state(false);
	let catSearch = $state('');
	let listItems = $state<readonly GarimpoItem[]>([]);

	// Hover preview for Índice view
	let hoveredProduct = $state<Product | null>(null);
	let previewX = $state(0);
	let previewY = $state(0);
	let brokenImages = $state<Record<string, boolean>>({});

	// Bottom Sheet & Shallow Routing state
	let sheetProduct = $state<Product | null>(null);
	let catalogUrlBeforeSheet = '';
	let catalogTitleBeforeSheet = '';
	let savedScrollY = 0;

	function markImageBroken(url?: string | null) {
		if (!url || brokenImages[url]) return;
		brokenImages = { ...brokenImages, [url]: true };
	}

	function getViewportDefaultView(): ViewMode {
		if (typeof window === 'undefined') return 'grade';
		return window.innerWidth < 640 ? 'mosaico' : 'grade';
	}

	function setViewMode(next: ViewMode) {
		viewMode = next;
		hasExplicitViewPreference = true;
		try {
			localStorage.setItem(VIEW_STORAGE_KEY, next);
		} catch {
			// Ignore storage errors
		}
	}

	function buildCatalogRelativeUrl(): string {
		const params = new URLSearchParams();
		if (activeCategory !== 'Todos') params.set('categoria', activeCategory);
		if (searchQuery.trim()) params.set('q', searchQuery.trim());
		if (sizeFilter) params.set('tamanho', sizeFilter);
		if (maxPrice > 0) params.set('precoMax', String(maxPrice));
		if (sortBy !== 'newest') params.set('ordem', sortBy);
		if (viewMode !== getViewportDefaultView()) {
			params.set('view', viewMode);
		} else if (hasExplicitViewPreference && initialExplicitView === viewMode) {
			params.set('view', viewMode);
		}

		const qs = params.toString();
		return qs ? `/?${qs}` : '/';
	}

	onMount(() => {
		if (!initialExplicitView) {
			let saved: ViewMode | null = null;
			try {
				saved = parseViewMode(localStorage.getItem(VIEW_STORAGE_KEY));
			} catch {
				saved = null;
			}
			viewMode = saved ?? getViewportDefaultView();
		}

		const unsub = garimpoItems.subscribe((val) => {
			listItems = val;
		});

		const onPopState = (e: PopStateEvent) => {
			const stateId = e.state?.sheetProductId;
			if (stateId) {
				const found = products.find((p) => p.id === stateId) || null;
				sheetProduct = found;
				if (found) {
					document.title = `${found.title} (${formatPrice(found.price)}) — ${getDisplayCategory(found.category)} | A Garagem Manaus`;
				}
			} else if (sheetProduct) {
				sheetProduct = null;
				if (catalogTitleBeforeSheet) {
					document.title = catalogTitleBeforeSheet;
				}
				requestAnimationFrame(() => window.scrollTo(0, savedScrollY));
			}
		};

		const onLogoClick = (e: MouseEvent) => {
			if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
			const anchor = (e.target as HTMLElement | null)?.closest('a[data-home-logo]');
			if (!anchor || window.location.pathname !== '/') return;
			e.preventDefault();
			if (sheetProduct) {
				sheetProduct = null;
				if (catalogTitleBeforeSheet) document.title = catalogTitleBeforeSheet;
			}
			clearAllFilters();
			filtersOpen = false;
			window.history.replaceState({}, '', '/');
			window.scrollTo({ top: 0, behavior: 'smooth' });
		};

		document.addEventListener('click', onLogoClick);
		window.addEventListener('popstate', onPopState);
		return () => {
			unsub();
			document.removeEventListener('click', onLogoClick);
			window.removeEventListener('popstate', onPopState);
		};
	});

	let categories = $derived(getAvailableCategories(products, managedCategories));
	let isCleanHome = $derived(
		activeCategory === 'Todos' &&
			!searchQuery.trim() &&
			!sizeFilter &&
			maxPrice === 0 &&
			sortBy === 'newest'
	);
	let showHomeBanner = $derived(Boolean(homeBanner?.enabled && isCleanHome));
	let visibleFilterCategories = $derived.by(() => {
		const q = catSearch.trim().toLowerCase();
		if (!q) return categories;
		return categories.filter((c) => c.toLowerCase().includes(q));
	});

	let currentSizes = $derived(getSizesForCategory(activeCategory));

	let globalMaxPrice = $derived.by(() => {
		const prices = products.map((p) => parsePrice(p.price)).filter((n) => n > 0);
		return prices.length > 0 ? Math.ceil(Math.max(...prices)) : 500;
	});

	let filteredProducts = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return products.filter((p) => {
			if (!matchesCategory(p.category, activeCategory)) return false;
			if (q) {
				const haystack = [p.title, getDisplayCategory(p.category), p.description, p.color, p.size]
					.filter(Boolean)
					.join(' ')
					.toLowerCase();
				if (!haystack.includes(q)) return false;
			}
			if (sizeFilter && (p.size || '').toLowerCase() !== sizeFilter.toLowerCase()) return false;
			if (maxPrice > 0) {
				const price = parsePrice(p.price);
				if (price > maxPrice) return false;
			}
			return true;
		});
	});

	let sortedProducts = $derived.by(() => {
		return [...filteredProducts].sort((a, b) => {
			if (sortBy === 'price-asc') {
				return parsePrice(a.price) - parsePrice(b.price);
			}
			if (sortBy === 'price-desc') {
				return parsePrice(b.price) - parsePrice(a.price);
			}
			const posA = a.position !== null && a.position !== undefined ? a.position : 999999;
			const posB = b.position !== null && b.position !== undefined ? b.position : 999999;
			if (posA !== posB) return posA - posB;
			return b.id - a.id;
		});
	});

	let isDefaultCuratedView = $derived(
		activeCategory === 'Todos' &&
			searchQuery.trim() === '' &&
			sizeFilter === '' &&
			maxPrice === 0 &&
			sortBy === 'newest' &&
			sortedProducts.length >= 3
	);

	let activeFiltersCount = $derived(
		(searchQuery.trim() ? 1 : 0) +
			(sizeFilter ? 1 : 0) +
			(maxPrice > 0 ? 1 : 0) +
			(sortBy !== 'newest' ? 1 : 0)
	);

	let activeChips = $derived.by(() => {
		const chips: Array<{ id: string; label: string; clear: () => void }> = [];
		if (activeCategory !== 'Todos') {
			chips.push({
				id: 'cat',
				label: `Categoria: ${activeCategory}`,
				clear: () => selectCategory('Todos')
			});
		}
		if (searchQuery.trim()) {
			chips.push({
				id: 'q',
				label: `Busca: "${searchQuery.trim()}"`,
				clear: () => (searchQuery = '')
			});
		}
		if (sizeFilter) {
			chips.push({
				id: 'size',
				label: `Tam. ${sizeFilter}`,
				clear: () => (sizeFilter = '')
			});
		}
		if (maxPrice > 0) {
			chips.push({
				id: 'price',
				label: `Até ${formatPrice(maxPrice)}`,
				clear: () => (maxPrice = 0)
			});
		}
		if (sortBy !== 'newest') {
			chips.push({
				id: 'sort',
				label: sortBy === 'price-asc' ? 'Menor preço' : 'Maior preço',
				clear: () => (sortBy = 'newest')
			});
		}
		return chips;
	});

	let sheetProductIndex = $derived.by(() => {
		if (!sheetProduct) return 0;
		return sortedProducts.findIndex((p) => p.id === sheetProduct?.id);
	});

	// Sync filter state to URL query parameters when Bottom Sheet is closed
	$effect(() => {
		if (typeof window === 'undefined' || sheetProduct) return;
		const target = buildCatalogRelativeUrl();
		window.history.replaceState({}, '', target);
	});

	function selectCategory(cat: string) {
		activeCategory = cat;
		const nextSizes = getSizesForCategory(cat);
		if (sizeFilter && !nextSizes.includes(sizeFilter)) {
			sizeFilter = '';
		}
	}

	function clearAllFilters() {
		activeCategory = 'Todos';
		searchQuery = '';
		sizeFilter = '';
		maxPrice = 0;
		sortBy = 'newest';
		catSearch = '';
	}

	function toggleGarimpo(e: MouseEvent, product: Product) {
		e.preventDefault();
		e.stopPropagation();
		if (!isProductAvailable(product)) return;
		if (isInGarimpoList(product.id, listItems)) {
			removeFromGarimpo(product.id);
		} else {
			addToGarimpo(product);
		}
	}

	function handleProductLinkClick(e: MouseEvent, product: Product) {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
			return;
		}
		e.preventDefault();
		if (typeof window === 'undefined') return;

		catalogUrlBeforeSheet = buildCatalogRelativeUrl();
		catalogTitleBeforeSheet = document.title;
		savedScrollY = window.scrollY;

		sheetProduct = product;
		hoveredProduct = null;

		const nextUrl = `/peca/${product.id}`;
		window.history.pushState({ sheetProductId: product.id }, '', nextUrl);
		document.title = `${product.title} (${formatPrice(product.price)}) — ${getDisplayCategory(product.category)} | A Garagem Manaus`;
	}

	function closeProductSheet() {
		if (!sheetProduct || typeof window === 'undefined') return;
		sheetProduct = null;
		const restoreUrl = catalogUrlBeforeSheet || buildCatalogRelativeUrl();
		if (window.location.pathname.startsWith('/peca/')) {
			window.history.replaceState({}, '', restoreUrl);
		}
		if (catalogTitleBeforeSheet) {
			document.title = catalogTitleBeforeSheet;
		}
		requestAnimationFrame(() => {
			window.scrollTo(0, savedScrollY);
		});
	}

	function navigateSheetProduct(delta: -1 | 1) {
		if (sheetProductIndex === -1) return;
		const targetIdx = sheetProductIndex + delta;
		const next = sortedProducts[targetIdx];
		if (!next || typeof window === 'undefined') return;

		sheetProduct = next;
		window.history.replaceState({ sheetProductId: next.id }, '', `/peca/${next.id}`);
		document.title = `${next.title} (${formatPrice(next.price)}) — ${getDisplayCategory(next.category)} | A Garagem Manaus`;
	}

	function handleRowMouseMove(e: MouseEvent, product: Product) {
		if (typeof window !== 'undefined' && window.innerWidth < 1024) return;
		hoveredProduct = product;
		const vw = window.innerWidth;
		const vh = window.innerHeight;
		previewX = Math.min(e.clientX + 24, vw - 248);
		previewY = Math.max(80, Math.min(e.clientY - 110, vh - 300));
	}
</script>

{#if showHomeBanner && homeBanner}
	<HomeBanner banner={homeBanner} />
{/if}

<!-- Editorial Masthead Strip -->
<section id="acervo" class="scroll-mt-16 border-b border-[var(--border-hairline)]">
	<div
		class="max-w-[1440px] mx-auto px-4 sm:px-8 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2"
	>
		<div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
			{#if showHomeBanner}
				<h2 class="text-lg sm:text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
					{activeCategory === 'Todos' ? 'Acervo Atual' : activeCategory}
				</h2>
			{:else}
				<h1 class="text-lg sm:text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
					{activeCategory === 'Todos' ? 'Acervo Atual' : activeCategory}
				</h1>
			{/if}
			<span class="text-xs sm:text-sm text-[var(--ink-secondary)]">
				Peças únicas garimpadas em Manaus
			</span>
		</div>

		<div class="flex items-center gap-4 font-mono-tech text-xs text-[var(--ink-secondary)]">
			<span class="text-[var(--ink-primary)]">
				{sortedProducts.length} {sortedProducts.length === 1 ? 'peça' : 'peças'}
			</span>
		</div>
	</div>
</section>

<!-- Hairline Category & Controls Bar -->
<section
	id="categorias"
	class="sticky top-16 z-[30] bg-[var(--bg-canvas)] lg:bg-[var(--bg-canvas-alpha)] lg:backdrop-blur-xs border-b border-[var(--border-hairline)]"
>
	<div
		class="max-w-[1440px] mx-auto px-4 sm:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-0 lg:gap-4"
	>
		<CategoryRail
			{categories}
			{activeCategory}
			onSelect={selectCategory}
		/>

		<!-- Filter Drawer Toggle + View Switcher -->
		<div class="flex items-center justify-between lg:justify-end gap-2 sm:gap-3 py-2.5 shrink-0 min-w-0">
			<button
				type="button"
				onclick={() => (filtersOpen = !filtersOpen)}
				class="text-[11px] sm:text-xs font-mono-tech px-2.5 sm:px-3 py-1.5 border transition-colors cursor-pointer whitespace-nowrap shrink-0 {filtersOpen ||
				activeFiltersCount > 0
					? 'border-[var(--ink-primary)] text-[var(--ink-primary)] bg-[var(--bg-surface)]'
					: 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'}"
				aria-expanded={filtersOpen}
			>
				Filtros{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''} {filtersOpen ? '−' : '+'}
			</button>

			<div
				class="inline-flex border border-[var(--border-hairline)] shrink-0"
				role="group"
				aria-label="Modo de visualização"
			>
				<button
					type="button"
					onclick={() => setViewMode('mosaico')}
					aria-pressed={viewMode === 'mosaico'}
					aria-label="Visualização em Mosaico (3 colunas)"
					class="inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-mono-tech whitespace-nowrap transition-colors cursor-pointer {viewMode ===
					'mosaico'
						? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-medium'
						: 'bg-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'}"
				>
					<svg
						class="hidden sm:inline-block w-3.5 h-3.5 shrink-0"
						viewBox="0 0 16 16"
						fill="none"
						stroke="currentColor"
						stroke-width="1.25"
						aria-hidden="true"
					>
						<rect x="1.5" y="1.5" width="3.5" height="3.5" />
						<rect x="6.25" y="1.5" width="3.5" height="3.5" />
						<rect x="11" y="1.5" width="3.5" height="3.5" />
						<rect x="1.5" y="6.25" width="3.5" height="3.5" />
						<rect x="6.25" y="6.25" width="3.5" height="3.5" />
						<rect x="11" y="6.25" width="3.5" height="3.5" />
						<rect x="1.5" y="11" width="3.5" height="3.5" />
						<rect x="6.25" y="11" width="3.5" height="3.5" />
						<rect x="11" y="11" width="3.5" height="3.5" />
					</svg>
					<span>Mosaico</span>
				</button>
				<button
					type="button"
					onclick={() => setViewMode('grade')}
					aria-pressed={viewMode === 'grade'}
					aria-label="Visualização em Grade editorial"
					class="inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-mono-tech whitespace-nowrap border-l border-[var(--border-hairline)] transition-colors cursor-pointer {viewMode ===
					'grade'
						? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-medium'
						: 'bg-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'}"
				>
					<svg
						class="hidden sm:inline-block w-3.5 h-3.5 shrink-0"
						viewBox="0 0 16 16"
						fill="none"
						stroke="currentColor"
						stroke-width="1.25"
						aria-hidden="true"
					>
						<rect x="1.5" y="1.5" width="5.5" height="5.5" />
						<rect x="9" y="1.5" width="5.5" height="5.5" />
						<rect x="1.5" y="9" width="5.5" height="5.5" />
						<rect x="9" y="9" width="5.5" height="5.5" />
					</svg>
					<span>Grade</span>
				</button>
				<button
					type="button"
					onclick={() => setViewMode('indice')}
					aria-pressed={viewMode === 'indice'}
					aria-label="Visualização em Índice técnico"
					class="inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-mono-tech whitespace-nowrap border-l border-[var(--border-hairline)] transition-colors cursor-pointer {viewMode ===
					'indice'
						? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-medium'
						: 'bg-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'}"
				>
					<svg
						class="hidden sm:inline-block w-3.5 h-3.5 shrink-0"
						viewBox="0 0 16 16"
						fill="none"
						stroke="currentColor"
						stroke-width="1.25"
						aria-hidden="true"
					>
						<line x1="1.5" y1="3.5" x2="14.5" y2="3.5" />
						<line x1="1.5" y1="8" x2="14.5" y2="8" />
						<line x1="1.5" y1="12.5" x2="14.5" y2="12.5" />
					</svg>
					<span>Índice</span>
				</button>
			</div>
		</div>
	</div>

	<!-- Active Filter Chips Strip (SXO 1-click removal) -->
	{#if activeChips.length > 0}
		<div class="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
			<div class="max-w-[1440px] mx-auto px-4 sm:px-8 py-2 flex flex-wrap items-center gap-2">
				<span class="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)] mr-1">
					Filtros ativos:
				</span>
				{#each activeChips as chip (chip.id)}
					<button
						type="button"
						onclick={chip.clear}
						class="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:border-[var(--ink-primary)] font-mono-tech text-[11px] text-[var(--ink-primary)] transition-colors cursor-pointer"
						aria-label={`Remover filtro ${chip.label}`}
					>
						<span>{chip.label}</span>
						<span class="text-[var(--ink-secondary)]">×</span>
					</button>
				{/each}
				<button
					type="button"
					onclick={clearAllFilters}
					class="ml-auto font-mono-tech text-[11px] text-[var(--ink-secondary)] hover:text-[#E03E2D] underline underline-offset-4 cursor-pointer"
				>
					Limpar tudo
				</button>
			</div>
		</div>
	{/if}

	<!-- Expandable Filter Panel -->
	{#if filtersOpen}
		<div class="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]">
			<div class="max-w-[1440px] mx-auto px-4 sm:px-8 py-6 grid grid-cols-1 md:grid-cols-12 gap-6">
				<div class="md:col-span-4 space-y-2">
					<label
						for="catalog-search"
						class="block font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]"
					>
						Buscar peça
					</label>
					<input
						id="catalog-search"
						type="text"
						bind:value={searchQuery}
						placeholder="Nome, cor, descrição..."
						class="w-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
					/>
				</div>

				<div class="md:col-span-2 space-y-2">
					<label
						for="catalog-sort"
						class="block font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]"
					>
						Ordenar por
					</label>
					<select
						id="catalog-sort"
						bind:value={sortBy}
						class="w-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:outline-none"
					>
						<option value="newest">Destaques</option>
						<option value="price-asc">Menor preço</option>
						<option value="price-desc">Maior preço</option>
					</select>
				</div>

				<div class="md:col-span-2 space-y-2">
					<label
						for="catalog-max-price"
						class="block font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]"
					>
						Preço máximo (R$)
					</label>
					<input
						id="catalog-max-price"
						type="number"
						min="0"
						max={globalMaxPrice}
						step="5"
						bind:value={maxPrice}
						placeholder={`Até ${globalMaxPrice}`}
						class="w-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2 text-sm font-mono-tech text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
					/>
				</div>

				<div class="md:col-span-4 space-y-2">
					<span class="block font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
						Tamanho
					</span>
					<div class="flex flex-wrap gap-1.5">
						{#each currentSizes as sz}
							<button
								type="button"
								onclick={() => (sizeFilter = sizeFilter === sz ? '' : sz)}
								class="px-2.5 py-1.5 text-xs font-mono-tech border transition-colors cursor-pointer {sizeFilter ===
								sz
									? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)]'
									: 'bg-[var(--bg-canvas)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'}"
							>
								{sz}
							</button>
						{/each}
					</div>
				</div>

				<div class="md:col-span-12 pt-4 border-t border-[var(--border-hairline)] space-y-3">
					<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
						<span class="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
							Todas as categorias
						</span>
						<input
							type="text"
							bind:value={catSearch}
							placeholder="Filtrar categoria..."
							class="w-full sm:w-56 bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-1.5 text-xs text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
						/>
					</div>
					<div class="flex flex-wrap gap-1.5">
						{#each visibleFilterCategories as cat}
							<button
								type="button"
								onclick={() => selectCategory(cat)}
								class="px-2.5 py-1 text-xs border transition-colors cursor-pointer {activeCategory ===
								cat
									? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)] font-medium'
									: 'bg-[var(--bg-canvas)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:text-[var(--ink-primary)]'}"
							>
								{cat}
							</button>
						{/each}
					</div>
				</div>
			</div>
		</div>
	{/if}
</section>

<!-- Main Catalog Stage -->
<div
	class="max-w-[1440px] mx-auto w-full flex-1 {viewMode === 'mosaico'
		? 'px-[2px] sm:px-8 pt-1.5 sm:pt-10'
		: 'px-3 sm:px-8 pt-6 sm:pt-12'}"
>
	{#if dbError && products.length === 0}
		<div class="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 sm:p-14 text-center max-w-2xl mx-auto my-8">
			<p class="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#E03E2D] mb-3">
				Conexão indisponível
			</p>
			<h2 class="text-xl font-semibold text-[var(--ink-primary)] mb-2">
				Não foi possível carregar o acervo no momento
			</h2>
			<p class="text-sm text-[var(--ink-secondary)]">
				Tente recarregar a página em instantes ou fale direto pelo WhatsApp.
			</p>
		</div>
	{:else if sortedProducts.length === 0}
		<div class="relative border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-20 px-6 text-center overflow-hidden">
			<div class="doodle-texture absolute inset-0 opacity-[0.04] pointer-events-none"></div>
			<div class="relative z-10 max-w-md mx-auto space-y-4">
				<p class="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
					00. Acervo
				</p>
				<h2 class="text-xl font-semibold text-[var(--ink-primary)]">Nenhuma peça encontrada com estes filtros</h2>
				<p class="text-sm text-[var(--ink-secondary)]">
					Tente ajustar a categoria, o tamanho ou o termo buscado.
				</p>
				<button
					type="button"
					onclick={clearAllFilters}
					class="mt-2 px-5 py-2.5 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-semibold tracking-tight hover:bg-[var(--btn-primary-hover)] transition-colors cursor-pointer"
				>
					Ver todo o acervo
				</button>
			</div>
		</div>
	{:else if viewMode === 'mosaico'}
		<!-- MOSAICO MODE (Instagram-style 3-column mobile, 4-6 cols tablet/desktop) -->
		<div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-[2px] sm:gap-1">
			{#each sortedProducts as item, idx (item.id)}
				{@const available = isProductAvailable(item)}
				{@const reserved = isProductReserved(item)}
				{@const inList = isInGarimpoList(item.id, listItems)}
				<article class="group relative bg-[var(--bg-surface)]">
					<a
						href={`/peca/${item.id}`}
						onclick={(e) => handleProductLinkClick(e, item)}
						aria-label={`${item.title} — ${formatPrice(item.price)}${item.size ? `, Tam. ${item.size}` : ''}`}
						class="relative block aspect-[3/4] overflow-hidden bg-[var(--bg-surface)] border border-[var(--border-hairline)] focus-visible:outline-1 focus-visible:outline-[var(--ink-primary)]"
					>
						{#if item.image_1 && !brokenImages[item.image_1]}
							<img
								src={item.image_1}
								alt={buildProductAlt(item)}
								loading={!showHomeBanner && idx < 9 ? 'eager' : 'lazy'}
								decoding="async"
								onerror={() => markImageBroken(item.image_1)}
								class="w-full h-full object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03] {!available
									? 'opacity-65'
									: ''}"
							/>
						{:else}
							<div class="doodle-texture absolute inset-0 opacity-[0.05]"></div>
							<div class="absolute inset-0 flex items-center justify-center font-mono-tech text-[10px] text-[var(--ink-muted)]">
								Sem foto
							</div>
						{/if}

						{#if reserved}
							<span
								class="absolute top-1 left-1 px-1 py-0.5 border font-mono-tech text-[9px] sm:text-[10px] uppercase tracking-[0.06em] leading-none"
								style="background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);"
							>
								Reservada
							</span>
						{:else if !available}
							<span
								class="absolute top-1 left-1 px-1 py-0.5 border font-mono-tech text-[9px] sm:text-[10px] uppercase tracking-[0.06em] leading-none"
								style="background: var(--status-error-bg); border-color: var(--status-error-border); color: var(--status-error-text);"
							>
								Vendido
							</span>
						{/if}

						<span
							class="absolute left-0 bottom-0 max-w-full bg-[var(--badge-overlay-bg)] border-t border-r border-[var(--border-hairline)] px-1.5 py-0.5 font-mono-tech text-[10px] sm:text-[11px] leading-tight text-[var(--ink-primary)] tabular-nums truncate"
						>
							{formatPrice(item.price)}{item.size ? ` · ${item.size}` : ''}
						</span>
					</a>

					{#if available}
						<button
							type="button"
							onclick={(e) => toggleGarimpo(e, item)}
							aria-pressed={inList}
							aria-label={inList
								? `Remover ${item.title} da Lista de Garimpo`
								: `Adicionar ${item.title} à Lista de Garimpo`}
							title={inList ? 'Remover da lista' : 'Adicionar à lista'}
							class="absolute top-1 right-1 z-10 w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center border transition-colors cursor-pointer {inList
								? 'bg-[var(--status-paid-border)] text-[var(--btn-primary-text)] border-[var(--status-paid-border)]'
								: 'bg-[var(--badge-overlay-bg)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:bg-[var(--btn-primary-bg)] hover:text-[var(--btn-primary-text)] hover:border-[var(--btn-primary-bg)]'}"
						>
							{#if inList}
								<svg
									class="w-3.5 h-3.5"
									viewBox="0 0 16 16"
									fill="none"
									stroke="currentColor"
									stroke-width="1.75"
									aria-hidden="true"
								>
									<path d="M3 8.5L6.5 12L13 4.5" />
								</svg>
							{:else}
								<svg
									class="w-3.5 h-3.5"
									viewBox="0 0 16 16"
									fill="none"
									stroke="currentColor"
									stroke-width="1.5"
									aria-hidden="true"
								>
									<line x1="8" y1="3" x2="8" y2="13" />
									<line x1="3" y1="8" x2="13" y2="8" />
								</svg>
							{/if}
						</button>
					{/if}
				</article>
			{/each}
		</div>
	{:else if viewMode === 'grade'}
		<!-- GRADE EDITORIAL MODE (2 cols mobile, Asymmetric Hero Bento on desktop) -->
		{#if isDefaultCuratedView}
			{@const hero = sortedProducts[0]}
			{@const hasFourSide = sortedProducts.length >= 5}
			{@const sideItems = hasFourSide ? sortedProducts.slice(1, 5) : sortedProducts.slice(1, 3)}
			{@const rest = hasFourSide ? sortedProducts.slice(5) : sortedProducts.slice(3)}

			<div class="grid grid-cols-2 md:grid-cols-3 gap-x-3 gap-y-6 sm:gap-x-5 sm:gap-y-10 lg:block">
				<div class="contents lg:grid lg:grid-cols-12 lg:gap-8 lg:pb-16 lg:border-b lg:border-[var(--border-hairline)] lg:items-stretch">
					{#each [hero] as item (item.id)}
						{@const available = isProductAvailable(item)}
						{@const inList = isInGarimpoList(item.id, listItems)}
						<article class="catalog-card lg:col-span-6 group flex flex-col">
							<a
								href={`/peca/${item.id}`}
								onclick={(e) => handleProductLinkClick(e, item)}
								class="flex flex-col flex-1"
							>
								<div class="flex items-center justify-between gap-2 mb-1.5 lg:mb-2">
									<span class="font-mono-tech text-[11px] sm:text-xs text-[var(--ink-secondary)]">{formatIndex(1)}</span>
									{#if isProductReserved(item)}
										<span
											class="font-mono-tech text-[9px] sm:text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 border"
											style="background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);"
										>
											Reservada
										</span>
									{:else if !available}
										<span
											class="font-mono-tech text-[9px] sm:text-[10px] uppercase tracking-[0.08em]"
											style="color: var(--status-error-text);"
										>
											Indisponível
										</span>
									{:else}
										<span class="hidden lg:inline font-mono-tech text-[10px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
											Destaque
										</span>
									{/if}
								</div>

								<h2
									class="text-sm sm:text-base lg:text-3xl font-semibold tracking-[-0.015em] lg:tracking-[-0.03em] leading-[1.25] lg:leading-[1.1] text-[var(--ink-primary)] transition-colors mb-1.5 lg:mb-2 line-clamp-2 lg:line-clamp-none min-h-[2.5em] lg:min-h-0"
								>
									{item.title}
								</h2>

								<p class="font-mono-tech text-[11px] sm:text-xs text-[var(--ink-secondary)] mb-2.5 sm:mb-3.5 lg:mb-4 tabular-nums">
									<span class="hidden sm:inline">{getDisplayCategory(item.category)} · </span>{item.size
										? `${item.size} · `
										: ''}<span class="text-[var(--ink-primary)] font-medium">{formatPrice(item.price)}</span>
								</p>

								<div
									class="relative aspect-[3/4] sm:aspect-[4/5] {hasFourSide
										? 'lg:aspect-auto lg:flex-1 lg:min-h-[540px]'
										: 'lg:aspect-[4/4]'} bg-[var(--bg-surface)] overflow-hidden border border-[var(--border-hairline)] mt-auto lg:mt-0"
								>
									{#if item.image_1 && !brokenImages[item.image_1]}
										<img
											src={item.image_1}
											alt={buildProductAlt(item)}
											loading={showHomeBanner ? 'lazy' : 'eager'}
											fetchpriority={showHomeBanner ? undefined : 'high'}
											decoding="async"
											onerror={() => markImageBroken(item.image_1)}
											class="{hasFourSide ? 'lg:absolute lg:inset-0 ' : ''}w-full h-full object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.02]"
										/>
										{#if item.image_2 && !brokenImages[item.image_2]}
											<img
												src={item.image_2}
												alt={buildProductAlt(item, 'vista alternativa')}
												loading="lazy"
												decoding="async"
												onerror={() => markImageBroken(item.image_2)}
												class="absolute inset-0 w-full h-full object-cover object-top opacity-0 group-hover:opacity-100 transition-opacity duration-500"
											/>
										{/if}
									{:else}
										<div class="doodle-texture absolute inset-0 opacity-[0.05]"></div>
										<div class="absolute inset-0 flex items-center justify-center font-mono-tech text-xs text-[var(--ink-muted)]">
											Sem foto
										</div>
									{/if}

									{#if !available}
										<div class="absolute inset-0 bg-[var(--bg-canvas)]/75 flex items-center justify-center">
											<span class="font-mono-tech text-[10px] sm:text-xs uppercase tracking-[0.12em] text-[var(--ink-primary)] border border-[var(--ink-primary)] px-2.5 py-1 bg-[var(--bg-canvas)]">
												{isProductReserved(item) ? 'Reservada' : 'Indisponível'}
											</span>
										</div>
									{/if}

									<div class="absolute bottom-2 right-2 sm:bottom-3 sm:right-3 flex items-center gap-1.5 sm:gap-2">
										{#if available}
											<button
												type="button"
												onclick={(e) => toggleGarimpo(e, item)}
												class="px-2 py-0.5 sm:px-3 sm:py-1.5 text-[10px] sm:text-[11px] font-mono-tech border transition-colors cursor-pointer {inList
													? 'bg-[var(--status-paid-border)] text-[var(--btn-primary-text)] border-[var(--status-paid-border)]'
													: 'bg-[var(--badge-overlay-bg)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:border-[var(--ink-primary)]'}"
											>
												{inList ? 'Na lista' : '+ Lista'}
											</button>
										{/if}
										<span
											class="hidden lg:inline-block px-3 py-1.5 text-[11px] font-mono-tech bg-[var(--badge-overlay-bg)] text-[var(--ink-primary)] border border-[var(--border-strong)] group-hover:bg-[var(--btn-primary-bg)] group-hover:text-[var(--btn-primary-text)] transition-colors"
										>
											Ver peça ↗
										</span>
									</div>
								</div>
							</a>
						</article>
					{/each}

					<div class="contents lg:col-span-6 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:gap-y-8 lg:content-start">
						{#each sideItems as item, subIdx (item.id)}
							{@const num = subIdx + 2}
							{@const available = isProductAvailable(item)}
							{@const inList = isInGarimpoList(item.id, listItems)}
							<article class="catalog-card group flex flex-col">
								<a
									href={`/peca/${item.id}`}
									onclick={(e) => handleProductLinkClick(e, item)}
									class="flex flex-col flex-1"
								>
									<div class="flex items-center justify-between gap-2 mb-1.5">
										<span class="font-mono-tech text-[11px] sm:text-xs text-[var(--ink-secondary)]">{formatIndex(num)}</span>
										{#if isProductReserved(item)}
											<span
												class="font-mono-tech text-[9px] sm:text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 border"
												style="background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);"
											>
												Reservada
											</span>
										{:else if !available}
											<span
												class="font-mono-tech text-[9px] sm:text-[10px] uppercase tracking-[0.08em]"
												style="color: var(--status-error-text);"
											>
												Indisponível
											</span>
										{/if}
									</div>

									<h2
										class="text-sm sm:text-base lg:text-lg font-semibold tracking-[-0.015em] lg:tracking-[-0.02em] leading-[1.25] lg:leading-[1.2] text-[var(--ink-primary)] transition-colors mb-1.5 line-clamp-2 min-h-[2.5em] lg:min-h-[2.4em]"
									>
										{item.title}
									</h2>

									<p class="font-mono-tech text-[11px] sm:text-xs text-[var(--ink-secondary)] mb-2.5 sm:mb-3 tabular-nums">
										<span class="hidden sm:inline">{getDisplayCategory(item.category)} · </span>{item.size
											? `${item.size} · `
											: ''}<span class="text-[var(--ink-primary)] font-medium">{formatPrice(item.price)}</span>
									</p>

									<div class="relative aspect-[3/4] sm:aspect-[4/5] bg-[var(--bg-surface)] overflow-hidden border border-[var(--border-hairline)] mt-auto lg:mt-0">
										{#if item.image_1 && !brokenImages[item.image_1]}
											<img
												src={item.image_1}
												alt={buildProductAlt(item)}
												loading={showHomeBanner ? 'lazy' : 'eager'}
												decoding="async"
												onerror={() => markImageBroken(item.image_1)}
												class="w-full h-full object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.02]"
											/>
											{#if item.image_2 && !brokenImages[item.image_2]}
												<img
													src={item.image_2}
													alt={buildProductAlt(item, 'vista alternativa')}
													loading="lazy"
													decoding="async"
													onerror={() => markImageBroken(item.image_2)}
													class="absolute inset-0 w-full h-full object-cover object-top opacity-0 group-hover:opacity-100 transition-opacity duration-500"
												/>
											{/if}
										{:else}
											<div class="doodle-texture absolute inset-0 opacity-[0.05]"></div>
											<div class="absolute inset-0 flex items-center justify-center font-mono-tech text-xs text-[var(--ink-muted)]">
												Sem foto
											</div>
										{/if}

										{#if !available}
											<div class="absolute inset-0 bg-[var(--bg-canvas)]/75 flex items-center justify-center">
												<span class="font-mono-tech text-[10px] sm:text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] border border-[var(--ink-primary)] px-2 py-1 bg-[var(--bg-canvas)]">
													{isProductReserved(item) ? 'Reservada' : 'Indisponível'}
												</span>
											</div>
										{/if}

										<div
											class="absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 flex items-center gap-1.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
										>
											{#if available}
												<button
													type="button"
													onclick={(e) => toggleGarimpo(e, item)}
													class="px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-mono-tech border transition-colors cursor-pointer {inList
														? 'bg-[var(--status-paid-border)] text-[var(--btn-primary-text)] border-[var(--status-paid-border)]'
														: 'bg-[var(--badge-overlay-bg)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:border-[var(--ink-primary)]'}"
												>
													{inList ? 'Na lista' : '+ Lista'}
												</button>
											{/if}
										</div>
									</div>
								</a>
							</article>
						{/each}
					</div>
				</div>

				{#if rest.length > 0}
					<div class="contents lg:pt-12 lg:grid lg:grid-cols-3 xl:grid-cols-4 lg:gap-x-6 lg:gap-y-12">
						{#each rest as item, idx (item.id)}
							{@const num = idx + (hasFourSide ? 6 : 4)}
							{@const available = isProductAvailable(item)}
							{@const inList = isInGarimpoList(item.id, listItems)}
							<article class="catalog-card group flex flex-col">
								<a
									href={`/peca/${item.id}`}
									onclick={(e) => handleProductLinkClick(e, item)}
									class="flex flex-col flex-1"
								>
									<div class="flex items-center justify-between gap-2 mb-1.5">
										<span class="font-mono-tech text-[11px] sm:text-xs text-[var(--ink-secondary)]">{formatIndex(num)}</span>
										{#if isProductReserved(item)}
											<span
												class="font-mono-tech text-[9px] sm:text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 border"
												style="background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);"
											>
												Reservada
											</span>
										{:else if !available}
											<span
												class="font-mono-tech text-[9px] sm:text-[10px] uppercase tracking-[0.08em]"
												style="color: var(--status-error-text);"
											>
												Indisponível
											</span>
										{/if}
									</div>

									<h3
										class="text-sm sm:text-base font-semibold tracking-[-0.015em] leading-[1.25] text-[var(--ink-primary)] transition-colors mb-1.5 line-clamp-2 min-h-[2.5em]"
									>
										{item.title}
									</h3>

									<p class="font-mono-tech text-[11px] sm:text-xs text-[var(--ink-secondary)] mb-2.5 sm:mb-3.5 tabular-nums">
										<span class="hidden sm:inline">{getDisplayCategory(item.category)} · </span>{item.size
											? `${item.size} · `
											: ''}<span class="text-[var(--ink-primary)] font-medium">{formatPrice(item.price)}</span>
									</p>

									<div class="relative aspect-[3/4] sm:aspect-[4/5] bg-[var(--bg-surface)] overflow-hidden border border-[var(--border-hairline)] mt-auto">
										{#if item.image_1 && !brokenImages[item.image_1]}
											<img
												src={item.image_1}
												alt={buildProductAlt(item)}
												loading="lazy"
												decoding="async"
												onerror={() => markImageBroken(item.image_1)}
												class="w-full h-full object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.02]"
											/>
											{#if item.image_2 && !brokenImages[item.image_2]}
												<img
													src={item.image_2}
													alt={buildProductAlt(item, 'vista alternativa')}
													loading="lazy"
													decoding="async"
													onerror={() => markImageBroken(item.image_2)}
													class="absolute inset-0 w-full h-full object-cover object-top opacity-0 group-hover:opacity-100 transition-opacity duration-500"
												/>
											{/if}
										{:else}
											<div class="doodle-texture absolute inset-0 opacity-[0.05]"></div>
											<div class="absolute inset-0 flex items-center justify-center font-mono-tech text-xs text-[var(--ink-muted)]">
												Sem foto
											</div>
										{/if}

										{#if !available}
											<div class="absolute inset-0 bg-[var(--bg-canvas)]/75 flex items-center justify-center">
												<span class="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-primary)] border border-[var(--ink-primary)] px-2 py-1 bg-[var(--bg-canvas)]">
													{isProductReserved(item) ? 'Reservada' : 'Indisponível'}
												</span>
											</div>
										{/if}

										<div
											class="absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 flex items-center gap-1.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
										>
											{#if available}
												<button
													type="button"
													onclick={(e) => toggleGarimpo(e, item)}
													class="px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-mono-tech border transition-colors cursor-pointer {inList
														? 'bg-[var(--status-paid-border)] text-[var(--btn-primary-text)] border-[var(--status-paid-border)]'
														: 'bg-[var(--badge-overlay-bg)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:border-[var(--ink-primary)]'}"
												>
													{inList ? 'Na lista' : '+ Lista'}
												</button>
											{/if}
										</div>
									</div>
								</a>
							</article>
						{/each}
					</div>
				{/if}
			</div>
		{:else}
			<div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-3 gap-y-6 sm:gap-x-6 sm:gap-y-12">
				{#each sortedProducts as item, idx (item.id)}
					{@const available = isProductAvailable(item)}
					{@const inList = isInGarimpoList(item.id, listItems)}
					<article class="catalog-card group flex flex-col">
						<a
							href={`/peca/${item.id}`}
							onclick={(e) => handleProductLinkClick(e, item)}
							class="flex flex-col flex-1"
						>
							<div class="flex items-center justify-between gap-2 mb-1.5">
								<span class="font-mono-tech text-[11px] sm:text-xs text-[var(--ink-secondary)]">{formatIndex(idx + 1)}</span>
								{#if isProductReserved(item)}
									<span
										class="font-mono-tech text-[9px] sm:text-[10px] uppercase tracking-[0.08em] px-1.5 py-0.5 border"
										style="background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);"
									>
										Reservada
									</span>
								{:else if !available}
									<span
										class="font-mono-tech text-[9px] sm:text-[10px] uppercase tracking-[0.08em]"
										style="color: var(--status-error-text);"
									>
										Indisponível
									</span>
								{/if}
							</div>

							<h2
								class="text-sm sm:text-base font-semibold tracking-[-0.015em] leading-[1.25] text-[var(--ink-primary)] transition-colors mb-1.5 line-clamp-2 min-h-[2.5em]"
							>
								{item.title}
							</h2>

							<p class="font-mono-tech text-[11px] sm:text-xs text-[var(--ink-secondary)] mb-2.5 sm:mb-3.5 tabular-nums">
								<span class="hidden sm:inline">{getDisplayCategory(item.category)} · </span>{item.size
									? `${item.size} · `
									: ''}<span class="text-[var(--ink-primary)] font-medium">{formatPrice(item.price)}</span>
							</p>

							<div class="relative aspect-[3/4] sm:aspect-[4/5] bg-[var(--bg-surface)] overflow-hidden border border-[var(--border-hairline)] mt-auto">
								{#if item.image_1 && !brokenImages[item.image_1]}
									<img
										src={item.image_1}
										alt={buildProductAlt(item)}
										loading={!showHomeBanner && idx < 4 ? 'eager' : 'lazy'}
										decoding="async"
										onerror={() => markImageBroken(item.image_1)}
										class="w-full h-full object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.02]"
									/>
									{#if item.image_2 && !brokenImages[item.image_2]}
										<img
											src={item.image_2}
											alt={buildProductAlt(item, 'vista alternativa')}
											loading="lazy"
											decoding="async"
											onerror={() => markImageBroken(item.image_2)}
											class="absolute inset-0 w-full h-full object-cover object-top opacity-0 group-hover:opacity-100 transition-opacity duration-500"
										/>
									{/if}
								{:else}
									<div class="doodle-texture absolute inset-0 opacity-[0.05]"></div>
									<div class="absolute inset-0 flex items-center justify-center font-mono-tech text-xs text-[var(--ink-muted)]">
										Sem foto
									</div>
								{/if}

								{#if !available}
									<div class="absolute inset-0 bg-[var(--bg-canvas)]/75 flex items-center justify-center">
										<span class="font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-primary)] border border-[var(--ink-primary)] px-2 py-1 bg-[var(--bg-canvas)]">
											{isProductReserved(item) ? 'Reservada' : 'Indisponível'}
										</span>
									</div>
								{/if}

								<div
									class="absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 flex items-center gap-1.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
								>
									{#if available}
										<button
											type="button"
											onclick={(e) => toggleGarimpo(e, item)}
											class="px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-mono-tech border transition-colors cursor-pointer {inList
												? 'bg-[var(--status-paid-border)] text-[var(--btn-primary-text)] border-[var(--status-paid-border)]'
												: 'bg-[var(--badge-overlay-bg)] text-[var(--ink-primary)] border-[var(--border-strong)] hover:border-[var(--ink-primary)]'}"
										>
											{inList ? 'Na lista' : '+ Lista'}
										</button>
									{/if}
								</div>
							</div>
						</a>
					</article>
				{/each}
			</div>
		{/if}
	{:else}
		<!-- ÍNDICE TÉCNICO MODE -->
		<div class="border-t border-[var(--border-hairline)] overflow-x-auto">
			<table class="w-full text-left border-collapse">
				<thead>
					<tr class="border-b border-[var(--border-hairline)] font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-muted)]">
						<th class="py-3 pr-3 font-normal w-14 sm:w-16">Foto</th>
						<th class="py-3 pr-4 font-normal">Peça</th>
						<th class="py-3 pr-4 font-normal hidden sm:table-cell">Categoria</th>
						<th class="py-3 pr-4 font-normal hidden md:table-cell">Detalhes</th>
						<th class="py-3 pr-4 font-normal text-right">Valor</th>
						<th class="py-3 pl-4 font-normal text-right w-36">Ação</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-[var(--border-hairline)]">
					{#each sortedProducts as item, idx (item.id)}
						{@const available = isProductAvailable(item)}
						{@const inList = isInGarimpoList(item.id, listItems)}
						<tr
							class="group hover:bg-[var(--bg-surface)] transition-colors"
							onmousemove={(e) => handleRowMouseMove(e, item)}
							onmouseleave={() => (hoveredProduct = null)}
						>
							<td class="py-2.5 pr-3 align-middle">
								<a
									href={`/peca/${item.id}`}
									onclick={(e) => handleProductLinkClick(e, item)}
									class="w-10 h-12 sm:w-11 sm:h-14 aspect-[4/5] bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-hidden block shrink-0"
									aria-label={`Abrir ${item.title}`}
								>
									{#if item.image_1 && !brokenImages[item.image_1]}
										<img
											src={item.image_1}
											alt={buildProductAlt(item)}
											width="44"
											height="55"
											loading={!showHomeBanner && idx < 4 ? 'eager' : 'lazy'}
											decoding="async"
											onerror={() => markImageBroken(item.image_1)}
											class="w-full h-full object-cover"
										/>
									{:else}
										<span class="w-full h-full flex items-center justify-center font-mono-tech text-[9px] text-[var(--ink-muted)]">
											S/F
										</span>
									{/if}
								</a>
							</td>
							<td class="py-3.5 pr-4 align-middle">
								<a
									href={`/peca/${item.id}`}
									onclick={(e) => handleProductLinkClick(e, item)}
									class="text-sm font-medium text-[var(--ink-primary)] group-hover:underline underline-offset-4 block"
								>
									{item.title}
								</a>
								<span class="sm:hidden font-mono-tech text-[11px] text-[var(--ink-secondary)]">
									{getDisplayCategory(item.category)}{item.size ? ` · ${item.size}` : ''}
								</span>
							</td>
							<td class="py-3.5 pr-4 font-mono-tech text-xs text-[var(--ink-secondary)] hidden sm:table-cell align-middle">
								{getDisplayCategory(item.category)}
							</td>
							<td class="py-3.5 pr-4 font-mono-tech text-xs text-[var(--ink-secondary)] hidden md:table-cell align-middle">
								{[item.size ? `Tam. ${item.size}` : null, item.color || null].filter(Boolean).join(' · ') || '—'}
							</td>
							<td class="py-3.5 pr-4 font-mono-tech text-sm text-[var(--ink-primary)] text-right align-middle whitespace-nowrap">
								{formatPrice(item.price)}
							</td>
							<td class="py-3.5 pl-4 text-right align-middle whitespace-nowrap">
								<div class="inline-flex items-center gap-2">
									{#if available}
										<button
											type="button"
											onclick={(e) => toggleGarimpo(e, item)}
											class="px-2 py-1 text-[11px] font-mono-tech border transition-colors cursor-pointer {inList
												? 'bg-[#1E5645] text-[#F4F3EE] border-[#1E5645]'
												: 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'}"
										>
											{inList ? 'Na lista' : '+ Lista'}
										</button>
									{:else if isProductReserved(item)}
										<span
											class="font-mono-tech text-[10px] uppercase px-1.5 py-0.5 border"
											style="background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);"
										>
											Reservada
										</span>
									{:else}
										<span class="font-mono-tech text-[10px] uppercase text-[#E03E2D]">Esgotado</span>
									{/if}
									<a
										href={`/peca/${item.id}`}
										onclick={(e) => handleProductLinkClick(e, item)}
										class="font-mono-tech text-xs text-[var(--ink-primary)] hover:underline underline-offset-4 px-1"
										aria-label={`Ver ${item.title}`}
									>
										↗
									</a>
								</div>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		{#if hoveredProduct && hoveredProduct.image_1 && !brokenImages[hoveredProduct.image_1]}
			<div
				class="hidden lg:block fixed z-[60] pointer-events-none w-[220px] h-[275px] bg-[var(--bg-surface)] border border-[var(--border-strong)] overflow-hidden"
				style={`left: ${previewX}px; top: ${previewY}px;`}
			>
				<img
					src={hoveredProduct.image_1}
					alt={buildProductAlt(hoveredProduct)}
					onerror={() => markImageBroken(hoveredProduct?.image_1)}
					class="w-full h-full object-cover"
				/>
				<div class="absolute inset-x-0 bottom-0 bg-[var(--badge-overlay-bg)] border-t border-[var(--border-hairline)] px-2.5 py-1.5 flex items-center justify-between gap-2">
					<span class="font-mono-tech text-[10px] text-[var(--ink-secondary)] truncate">
						{getDisplayCategory(hoveredProduct.category)}
					</span>
					<span class="font-mono-tech text-[11px] text-[var(--ink-primary)] shrink-0">
						{formatPrice(hoveredProduct.price)}
					</span>
				</div>
			</div>
		{/if}
	{/if}
</div>

<ProductBottomSheet
	product={sheetProduct}
	indexNumber={sheetProductIndex >= 0 ? sheetProductIndex + 1 : 1}
	hasPrev={sheetProductIndex > 0}
	hasNext={sheetProductIndex >= 0 && sheetProductIndex < sortedProducts.length - 1}
	{storeSettings}
	onClose={closeProductSheet}
	onNavigate={navigateSheetProduct}
/>
