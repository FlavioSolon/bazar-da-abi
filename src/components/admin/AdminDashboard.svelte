<script lang="ts">
	import { untrack } from 'svelte';
	import type { Product } from '../../lib/catalog';
	import {
		formatPrice,
		getDisplayCategory,
		isProductAvailable,
		matchesCategory,
		parseProductCategories
	} from '../../lib/catalog';
	import {
		DEFAULT_STORE_SETTINGS,
		isProductReserved,
		type AdminOrder,
		type PublicStoreSettings
	} from '../../lib/checkout';
	import {
		buildDefaultCategories,
		DEFAULT_HOME_BANNER,
		type CategoryItem,
		type HomeBannerConfig
	} from '../../lib/siteConfig';
	import BannerEditor from './BannerEditor.svelte';
	import CategoryManager from './CategoryManager.svelte';
	import OrdersManager from './OrdersManager.svelte';
	import ProductForm from './ProductForm.svelte';
	import ReorderGrid from './ReorderGrid.svelte';
	import StoreSettingsPanel from './StoreSettingsPanel.svelte';

	interface Props {
		initialAuthenticated?: boolean;
		initialProducts?: Product[];
		initialCategories?: CategoryItem[];
		initialBanner?: HomeBannerConfig;
		initialOrders?: AdminOrder[];
		initialSettings?: PublicStoreSettings;
	}

	let {
		initialAuthenticated = false,
		initialProducts = [],
		initialCategories = buildDefaultCategories(),
		initialBanner = DEFAULT_HOME_BANNER,
		initialOrders = [],
		initialSettings = DEFAULT_STORE_SETTINGS
	}: Props = $props();

	let authenticated = $state(untrack(() => initialAuthenticated));
	let products = $state<Product[]>(untrack(() => initialProducts));
	let categories = $state<CategoryItem[]>(untrack(() => initialCategories));
	let banner = $state<HomeBannerConfig>(untrack(() => initialBanner));
	let orders = $state<AdminOrder[]>(untrack(() => initialOrders));
	let storeSettings = $state<PublicStoreSettings>(untrack(() => initialSettings));
	let activeTab = $state<'inventory' | 'categories' | 'banner' | 'orders' | 'settings'>('inventory');
	let theme = $state<'light' | 'dark'>('light');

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
		const meta = document.getElementById('theme-color-meta');
		if (meta) {
			meta.setAttribute('content', next === 'dark' ? '#060606' : '#FAF9F6');
		}
		try {
			localStorage.setItem('agaragem_theme', next);
		} catch {}
	}

	// Auth Gate State
	let passwordInput = $state('');
	let showPassword = $state(false);
	let loginLoading = $state(false);
	let authError = $state('');

	// Filter & Pagination State
	let searchTerm = $state('');
	let catSearch = $state('');
	let selectedCategory = $state('Todos');
	let visibilityFilter = $state<'all' | 'visible' | 'hidden'>('all');
	let currentPage = $state(1);
	const itemsPerPage = 12;

	// UI Modes
	let showForm = $state(false);
	let editingProduct = $state<Product | null>(null);
	let isReordering = $state(false);
	let syncingAbacate = $state(false);
	let isSavingOrder = $state(false);
	let productToDelete = $state<Product | null>(null);
	let lightboxImage = $state<string | null>(null);

	// Toast State
	let toast = $state<{ message: string; type: 'success' | 'error' } | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | null = null;

	function showToast(message: string, type: 'success' | 'error' = 'success') {
		toast = { message, type };
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toast = null;
		}, 3500);
	}

	let filterCategories = $derived.by(() => {
		const q = catSearch.trim().toLowerCase();
		const list = categories.map((c) => c.name);
		for (const p of products) {
			for (const clean of parseProductCategories(p.category)) {
				if (clean && !list.includes(clean)) list.push(clean);
			}
		}
		if (!q) return list;
		return list.filter((c) => c.toLowerCase().includes(q));
	});

	let filteredProducts = $derived.by(() => {
		const q = searchTerm.trim().toLowerCase();
		return products.filter((p) => {
			if (q && !p.title.toLowerCase().includes(q)) return false;
			if (!matchesCategory(p.category, selectedCategory)) return false;
			if (visibilityFilter === 'visible' && !p.is_visible) return false;
			if (visibilityFilter === 'hidden' && p.is_visible) return false;
			return true;
		});
	});

	let totalPages = $derived(Math.max(1, Math.ceil(filteredProducts.length / itemsPerPage)));

	$effect(() => {
		if (currentPage > totalPages) currentPage = totalPages;
	});

	let paginatedProducts = $derived(
		filteredProducts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
	);

	let visibleCount = $derived(products.filter((p) => p.is_visible).length);
	let hiddenCount = $derived(products.filter((p) => !p.is_visible).length);

	let reorderItems = $derived.by(() => {
		return [...filteredProducts]
			.filter((p) => p.is_visible)
			.sort((a, b) => {
				const posA = a.position !== null && a.position !== undefined ? a.position : 999999;
				const posB = b.position !== null && b.position !== undefined ? b.position : 999999;
				if (posA !== posB) return posA - posB;
				return b.id - a.id;
			});
	});

	async function safeJson<T>(res: Response): Promise<T | null> {
		const raw = await res.text();
		if (!raw) return null;
		try {
			return JSON.parse(raw) as T;
		} catch {
			return null;
		}
	}

	async function fetchAdminProducts() {
		const res = await fetch('/api/admin/products');
		if (res.status === 401) {
			authenticated = false;
			products = [];
			return;
		}
		const json = await safeJson<{ products?: Product[]; error?: string }>(res);
		if (res.ok && json?.products) {
			products = json.products;
		} else {
			showToast(json?.error || `Erro ao carregar produtos (HTTP ${res.status}).`, 'error');
		}
	}

	async function fetchAdminCategories() {
		const res = await fetch('/api/admin/categories');
		const json = await safeJson<{ categories?: CategoryItem[] }>(res);
		if (res.ok && json?.categories) {
			categories = json.categories;
		}
	}

	async function fetchAdminBanner() {
		const res = await fetch('/api/admin/banner');
		const json = await safeJson<{ banner?: HomeBannerConfig }>(res);
		if (res.ok && json?.banner) {
			banner = json.banner;
		}
	}

	async function fetchAdminOrders() {
		const res = await fetch('/api/admin/orders?status=all');
		const json = await safeJson<{ orders?: AdminOrder[] }>(res);
		if (res.ok && json?.orders) {
			orders = json.orders;
		}
	}

	async function fetchAdminSettings() {
		const res = await fetch('/api/admin/settings');
		const json = await safeJson<{ settings?: PublicStoreSettings }>(res);
		if (res.ok && json?.settings) {
			storeSettings = json.settings;
		}
	}

	async function handleLogin(e: SubmitEvent) {
		e.preventDefault();
		if (loginLoading) return;
		loginLoading = true;
		authError = '';
		try {
			const res = await fetch('/api/admin/login', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ password: passwordInput })
			});
			const json = await safeJson<{ ok?: boolean; error?: string }>(res);
			if (!res.ok || !json?.ok) {
				authError = json?.error || 'Senha incorreta. Tente novamente.';
				passwordInput = '';
				return;
			}
			authenticated = true;
			passwordInput = '';
			await Promise.all([
				fetchAdminProducts(),
				fetchAdminCategories(),
				fetchAdminBanner(),
				fetchAdminOrders(),
				fetchAdminSettings()
			]);
		} catch {
			authError = 'Erro de conexão ao autenticar.';
		} finally {
			loginLoading = false;
		}
	}

	async function syncAllWithAbacatePay() {
		if (syncingAbacate) return;
		syncingAbacate = true;
		try {
			const res = await fetch('/api/admin/products/sync-abacatepay', { method: 'POST' });
			const json = await safeJson<{
				ok?: boolean;
				env?: string;
				total?: number;
				created?: number;
				reused?: number;
				recreated?: number;
				failed?: number;
				error?: string;
			}>(res);
			if (!res.ok || !json) {
				showToast(json?.error || `Falha ao sincronizar (HTTP ${res.status}).`, 'error');
				return;
			}
			const createdCount = (json.created || 0) + (json.recreated || 0);
			const envLabel = json.env === 'production' ? 'Produção' : 'Sandbox';
			if (json.failed && json.failed > 0) {
				showToast(
					`AbacatePay (${envLabel}): ${createdCount} sincronizados, ${json.reused || 0} já ativos, ${json.failed} falhas.`,
					'error'
				);
			} else {
				showToast(
					`AbacatePay (${envLabel}): ${createdCount} enviados, ${json.reused || 0} já sincronizados.`
				);
			}
			await fetchAdminProducts();
		} catch {
			showToast('Erro de conexão ao sincronizar com AbacatePay.', 'error');
		} finally {
			syncingAbacate = false;
		}
	}

	async function handleLogout() {
		await fetch('/api/admin/logout', { method: 'POST' });
		authenticated = false;
		products = [];
	}

	function openCreateForm() {
		isReordering = false;
		editingProduct = null;
		showForm = true;
	}

	function openEditForm(product: Product) {
		isReordering = false;
		editingProduct = product;
		showForm = true;
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function handleFormSaved(saved: Product, isEdit: boolean) {
		if (isEdit) {
			products = products.map((p) => (p.id === saved.id ? saved : p));
			showToast('Peça atualizada.');
		} else {
			products = [saved, ...products];
			showToast('Peça cadastrada.');
		}
		showForm = false;
		editingProduct = null;
	}

	async function toggleVisibility(product: Product) {
		const nextVis = !product.is_visible;
		products = products.map((p) => (p.id === product.id ? { ...p, is_visible: nextVis } : p));

		try {
			const res = await fetch(`/api/admin/products/${product.id}/visibility`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ is_visible: nextVis })
			});
			if (!res.ok) throw new Error('Falha ao atualizar');
			showToast(nextVis ? 'Peça visível na vitrine.' : 'Peça ocultada da vitrine.');
		} catch {
			products = products.map((p) =>
				p.id === product.id ? { ...p, is_visible: !nextVis } : p
			);
			showToast('Erro ao alterar visibilidade.', 'error');
		}
	}

	async function confirmDelete() {
		if (!productToDelete) return;
		const target = productToDelete;
		productToDelete = null;

		try {
			const res = await fetch(`/api/admin/products/${target.id}`, { method: 'DELETE' });
			if (!res.ok) {
				const json = await safeJson<{ error?: string }>(res);
				showToast(json?.error || 'Erro ao excluir peça.', 'error');
				return;
			}
			products = products.filter((p) => p.id !== target.id);
			showToast('Peça excluída.');
		} catch {
			showToast('Erro de conexão ao excluir.', 'error');
		}
	}

	async function handleSaveOrder(orderedSubset: Product[]) {
		isSavingOrder = true;
		try {
			const allSorted = [...products].sort((a, b) => {
				const posA = a.position !== null && a.position !== undefined ? a.position : 999999;
				const posB = b.position !== null && b.position !== undefined ? b.position : 999999;
				if (posA !== posB) return posA - posB;
				return b.id - a.id;
			});

			const subsetIds = new Set(orderedSubset.map((i) => i.id));
			const slotIndices: number[] = [];
			allSorted.forEach((p, idx) => {
				if (subsetIds.has(p.id)) slotIndices.push(idx);
			});

			const payloadOrder = orderedSubset.map((item, idx) => ({
				id: item.id,
				position: slotIndices[idx] ?? idx
			}));

			const res = await fetch('/api/admin/products/order', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ order: payloadOrder })
			});

			if (!res.ok) {
				showToast('Erro ao salvar a ordem.', 'error');
				return;
			}

			await fetchAdminProducts();
			isReordering = false;
			showToast('Ordem da vitrine atualizada.');
		} catch {
			showToast('Erro ao salvar a ordem.', 'error');
		} finally {
			isSavingOrder = false;
		}
	}
</script>

{#if !authenticated}
	<!-- LOGIN GATE -->
	<div class="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-4">
		<div class="w-full max-w-sm bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-8 space-y-6">
			<div class="space-y-2 border-b border-[var(--border-hairline)] pb-5 flex items-start justify-between gap-3">
				<div>
					<img src="/brand/logo-agaragem-dark.webp" alt="a garagem" class="logo-for-light h-8 w-auto" />
					<img src="/brand/logo-agaragem.webp" alt="a garagem" class="logo-for-dark h-8 w-auto" />
					<p class="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[var(--ink-secondary)] pt-2">
						Painel Administrativo
					</p>
				</div>
				<button
					type="button"
					onclick={toggleTheme}
					class="px-2 py-1 border border-[var(--border-hairline)] font-mono-tech text-[10px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
				>
					{theme === 'dark' ? 'Claro' : 'Escuro'}
				</button>
			</div>

			<form onsubmit={handleLogin} class="space-y-4">
				<div class="space-y-1.5">
					<label
						for="admin-pass"
						class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]"
					>
						Senha de acesso
					</label>
					<div class="relative">
						<input
							id="admin-pass"
							type={showPassword ? 'text' : 'password'}
							bind:value={passwordInput}
							required
							placeholder="••••••••"
							class="w-full bg-[var(--bg-sheet)] border px-3.5 py-3 pr-16 text-sm font-mono-tech text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none {authError
								? 'border-[#E03E2D]'
								: 'border-[var(--border-hairline)] focus:border-[var(--ink-primary)]'}"
						/>
						<button
							type="button"
							onclick={() => (showPassword = !showPassword)}
							class="absolute right-3 top-1/2 -translate-y-1/2 font-mono-tech text-[10px] uppercase text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
						>
							{showPassword ? 'Ocultar' : 'Mostrar'}
						</button>
					</div>
				</div>

				{#if authError}
					<p class="font-mono-tech text-xs text-[#E03E2D]">{authError}</p>
				{/if}

				<button
					type="submit"
					disabled={loginLoading}
					class="w-full py-3 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-xs font-semibold tracking-tight disabled:opacity-50 cursor-pointer"
				>
					{loginLoading ? 'Verificando...' : 'Entrar no Admin'}
				</button>
			</form>

			<div class="pt-2 border-t border-[var(--border-hairline)] flex justify-between items-center">
				<a href="/" class="font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
					← Voltar ao Acervo
				</a>
			</div>
		</div>
	</div>
{:else}
	<!-- UTILITARIAN ADMIN WORKSPACE -->
	<div class="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] pb-20">
		<!-- Top Admin Header -->
		<header class="sticky top-0 z-[40] bg-[var(--bg-canvas-alpha)] backdrop-blur-sm border-b border-[var(--border-hairline)]">
			<div class="max-w-[1440px] mx-auto px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
				<div class="flex items-center gap-4">
					<a href="/admin" class="inline-flex items-center gap-3">
						<img src="/brand/logo-agaragem-dark.webp" alt="a garagem" class="logo-for-light h-7 w-auto" />
						<img src="/brand/logo-agaragem.webp" alt="a garagem" class="logo-for-dark h-7 w-auto" />
						<span class="font-mono-tech text-[10px] uppercase tracking-[0.14em] px-2 py-0.5 border border-[var(--border-strong)] text-[var(--ink-secondary)]">
							Admin
						</span>
					</a>
					<div class="hidden sm:flex items-center gap-3 font-mono-tech text-xs text-[var(--ink-secondary)] border-l border-[var(--border-hairline)] pl-4">
						<span>Total: <strong class="text-[var(--ink-primary)] font-medium">{products.length}</strong></span>
						<span>Visíveis: <strong class="text-[var(--ink-primary)] font-medium">{visibleCount}</strong></span>
						<span>Ocultos: <strong class="text-[var(--ink-secondary)] font-medium">{hiddenCount}</strong></span>
					</div>
				</div>

				<div class="flex flex-wrap items-center gap-2">
					<button
						type="button"
						onclick={toggleTheme}
						class="px-3 py-2 border border-[var(--border-hairline)] hover:border-[var(--border-strong)] font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
					>
						{theme === 'dark' ? 'Tema Claro' : 'Tema Escuro'}
					</button>

					<button
						type="button"
						disabled={syncingAbacate}
						onclick={syncAllWithAbacatePay}
						class="px-3 py-2 border border-[var(--border-hairline)] hover:border-[var(--border-strong)] font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-50 cursor-pointer"
					>
						{syncingAbacate ? 'Sincronizando...' : 'Sincronizar AbacatePay'}
					</button>

					<button
						type="button"
						onclick={() => {
							activeTab = 'inventory';
							showForm = false;
							isReordering = !isReordering;
						}}
						class="px-3 py-2 border font-mono-tech text-xs transition-colors cursor-pointer {isReordering
							? 'border-[var(--ink-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
							: 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'}"
					>
						{isReordering ? 'Sair da Ordenação ×' : 'Ordenar Vitrine'}
					</button>

					<button
						type="button"
						onclick={() => {
							activeTab = 'inventory';
							openCreateForm();
						}}
						class="px-4 py-2 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-xs font-semibold tracking-tight cursor-pointer"
					>
						+ Nova Peça
					</button>

					<a
						href="/admin/pedidos"
						class="px-3 py-2 border border-[var(--border-hairline)] hover:border-[var(--border-strong)] font-mono-tech text-xs text-[var(--ink-primary)]"
					>
						Pedidos ({orders.length})
					</a>

					<a
						href="/"
						class="px-3 py-2 border border-[var(--border-hairline)] font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
					>
						Ver Loja ↗
					</a>

					<button
						type="button"
						onclick={handleLogout}
						class="px-3 py-2 border border-[var(--border-hairline)] font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[#E03E2D] cursor-pointer"
					>
						Sair
					</button>
				</div>
			</div>
		</header>

		<div class="max-w-[1440px] mx-auto px-4 sm:px-8 pt-6">
			<!-- Admin Section Tabs -->
			<nav
				aria-label="Seções do painel administrativo"
				class="flex flex-wrap items-center gap-2 border-b border-[var(--border-hairline)] pb-4 mb-6"
			>
				<button
					type="button"
					onclick={() => (activeTab = 'inventory')}
					class="px-3.5 py-2 border font-mono-tech text-xs transition-colors cursor-pointer {activeTab ===
					'inventory'
						? 'border-[var(--ink-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
						: 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'}"
				>
					01. Inventário ({products.length})
				</button>
				<button
					type="button"
					onclick={() => {
						activeTab = 'categories';
						showForm = false;
						isReordering = false;
					}}
					class="px-3.5 py-2 border font-mono-tech text-xs transition-colors cursor-pointer {activeTab ===
					'categories'
						? 'border-[var(--ink-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
						: 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'}"
				>
					02. Categorias ({categories.length})
				</button>
				<button
					type="button"
					onclick={() => {
						activeTab = 'banner';
						showForm = false;
						isReordering = false;
					}}
					class="px-3.5 py-2 border font-mono-tech text-xs transition-colors cursor-pointer {activeTab ===
					'banner'
						? 'border-[var(--ink-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
						: 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'}"
				>
					03. Banner Home ({banner.enabled ? 'Ativo' : 'Oculto'})
				</button>
				<button
					type="button"
					onclick={() => {
						activeTab = 'orders';
						showForm = false;
						isReordering = false;
					}}
					class="px-3.5 py-2 border font-mono-tech text-xs transition-colors cursor-pointer {activeTab ===
					'orders'
						? 'border-[var(--ink-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
						: 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'}"
				>
					04. Pedidos ({orders.length})
				</button>
				<button
					type="button"
					onclick={() => {
						activeTab = 'settings';
						showForm = false;
						isReordering = false;
					}}
					class="px-3.5 py-2 border font-mono-tech text-xs transition-colors cursor-pointer {activeTab ===
					'settings'
						? 'border-[var(--ink-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
						: 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'}"
				>
					05. Checkout &amp; Frete
				</button>
			</nav>

			{#if activeTab === 'categories'}
				<CategoryManager
					{categories}
					{products}
					onUpdated={async (nextCategories, refreshProducts) => {
						categories = nextCategories;
						if (refreshProducts) {
							await fetchAdminProducts();
						}
					}}
					onNotify={(msg, type = 'success') => showToast(msg, type)}
				/>
			{:else if activeTab === 'banner'}
				<BannerEditor
					{banner}
					onSaved={(nextBanner) => (banner = nextBanner)}
					onNotify={(msg, type = 'success') => showToast(msg, type)}
				/>
			{:else if activeTab === 'orders'}
				<OrdersManager
					initialOrders={orders}
					onNotify={(msg, type = 'success') => showToast(msg, type)}
				/>
			{:else if activeTab === 'settings'}
				<StoreSettingsPanel
					settings={storeSettings}
					onSaved={(nextSettings) => (storeSettings = nextSettings)}
					onNotify={(msg, type = 'success') => showToast(msg, type)}
				/>
			{:else}
			{#if showForm}
				<ProductForm
					{editingProduct}
					categories={categories.map((c) => c.name)}
					{storeSettings}
					onCancel={() => {
						showForm = false;
						editingProduct = null;
					}}
					onSaved={handleFormSaved}
					onError={(msg) => showToast(msg, 'error')}
				/>
			{/if}

			{#if isReordering}
				<ReorderGrid
					items={reorderItems}
					isSaving={isSavingOrder}
					onSave={handleSaveOrder}
					onClose={() => (isReordering = false)}
				/>
			{:else}
				<!-- Filter Toolbar -->
				<div class="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-3 sm:p-4 mb-4 grid grid-cols-1 md:grid-cols-12 gap-3">
					<div class="md:col-span-4">
						<input
							type="text"
							bind:value={searchTerm}
							oninput={() => (currentPage = 1)}
							placeholder="Buscar por nome..."
							class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
						/>
					</div>

					<div class="md:col-span-3">
						<input
							type="text"
							bind:value={catSearch}
							placeholder="Filtrar categoria..."
							class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
						/>
					</div>

					<div class="md:col-span-3">
						<select
							bind:value={selectedCategory}
							onchange={() => (currentPage = 1)}
							class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:outline-none"
						>
							<option value="Todos">Todas as categorias</option>
							{#each filterCategories as cat}
								<option value={cat}>{cat}</option>
							{/each}
						</select>
					</div>

					<div class="md:col-span-2">
						<select
							bind:value={visibilityFilter}
							onchange={() => (currentPage = 1)}
							class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:outline-none"
						>
							<option value="all">Todos status</option>
							<option value="visible">Visíveis</option>
							<option value="hidden">Ocultos</option>
						</select>
					</div>
				</div>

				<!-- High-Density Product Table (Desktop) -->
				<div class="bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
					<div class="px-4 sm:px-5 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between">
						<span class="font-mono-tech text-xs uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
							Inventário ({filteredProducts.length})
						</span>
						<span class="font-mono-tech text-xs text-[var(--ink-muted)]">
							Página {currentPage} / {totalPages}
						</span>
					</div>

					{#if paginatedProducts.length === 0}
						<div class="py-16 text-center font-mono-tech text-sm text-[var(--ink-secondary)]">
							Nenhuma peça encontrada com os filtros atuais.
						</div>
					{:else}
						<div class="hidden md:block overflow-x-auto">
							<table class="w-full text-left border-collapse">
								<thead>
									<tr class="border-b border-[var(--border-hairline)] font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)] bg-[var(--bg-sheet)]">
										<th class="px-4 py-3 font-normal w-16">ID</th>
										<th class="px-4 py-3 font-normal">Peça</th>
										<th class="px-4 py-3 font-normal">Categoria</th>
										<th class="px-4 py-3 font-normal">Valor</th>
										<th class="px-4 py-3 font-normal">Estoque</th>
										<th class="px-4 py-3 font-normal text-center">Visibilidade</th>
										<th class="px-4 py-3 font-normal text-right">Ações</th>
									</tr>
								</thead>
								<tbody class="divide-y divide-[var(--border-hairline)]">
									{#each paginatedProducts as product (product.id)}
										{@const available = isProductAvailable(product)}
										<tr class="hover:bg-[var(--bg-surface-hover)] transition-colors">
											<td class="px-4 py-3 font-mono-tech text-xs text-[var(--ink-muted)]">
												#{product.id}
											</td>
											<td class="px-4 py-3">
												<div class="flex items-center gap-3">
													<div class="flex gap-1 shrink-0">
														{#each [product.image_1, product.image_2, product.image_3].filter(Boolean) as img}
															<button
																type="button"
																onclick={() => (lightboxImage = img || null)}
																class="w-9 h-11 bg-[var(--bg-sheet)] border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] overflow-hidden cursor-pointer"
																aria-label="Ampliar imagem"
															>
																<img src={img} alt={product.title} class="w-full h-full object-cover" />
															</button>
														{/each}
													</div>
													<div class="min-w-0">
														<p class="text-sm font-medium text-[var(--ink-primary)] truncate max-w-xs">
															{product.title}
														</p>
														<p class="font-mono-tech text-[11px] text-[var(--ink-secondary)]">
															{[product.size ? `Tam. ${product.size}` : null, product.color || null]
																.filter(Boolean)
																.join(' · ') || '—'}
														</p>
													</div>
												</div>
											</td>
											<td class="px-4 py-3 font-mono-tech text-xs text-[var(--ink-secondary)]">
												{getDisplayCategory(product.category)}
											</td>
											<td class="px-4 py-3 font-mono-tech text-sm text-[var(--ink-primary)] whitespace-nowrap">
												{formatPrice(product.price)}
											</td>
											<td class="px-4 py-3">
												{#if isProductReserved(product)}
													<span
														class="inline-block font-mono-tech text-[10px] uppercase tracking-[0.08em] px-2 py-0.5 border"
														style="background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);"
													>
														Reservada
													</span>
												{:else if available}
													<span
														class="inline-block font-mono-tech text-[10px] uppercase tracking-[0.08em] px-2 py-0.5 border"
														style="background: var(--status-paid-bg); border-color: var(--status-paid-border); color: var(--status-paid-text);"
													>
														Disp. ({product.quantity ?? 1})
													</span>
												{:else}
													<span
														class="inline-block font-mono-tech text-[10px] uppercase tracking-[0.08em] px-2 py-0.5 border"
														style="background: var(--status-error-bg); border-color: var(--status-error-border); color: var(--status-error-text);"
													>
														Esgotado
													</span>
												{/if}
											</td>
											<td class="px-4 py-3 text-center">
												<button
													type="button"
													onclick={() => toggleVisibility(product)}
													class="font-mono-tech text-[10px] uppercase tracking-[0.08em] px-2.5 py-1 border transition-colors cursor-pointer {product.is_visible
														? 'border-[var(--border-strong)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
														: 'border-[var(--border-hairline)] bg-[var(--bg-sheet)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'}"
												>
													{product.is_visible ? 'Visível' : 'Oculto'}
												</button>
											</td>
											<td class="px-4 py-3 text-right whitespace-nowrap">
												<div class="inline-flex items-center gap-2">
													<a
														href={`/peca/${product.id}`}
														target="_blank"
														rel="noopener noreferrer"
														class="font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] px-1.5 py-1"
														title="Abrir página da peça"
													>
														↗
													</a>
													<button
														type="button"
														onclick={() => openEditForm(product)}
														class="font-mono-tech text-xs text-[var(--ink-primary)] border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] px-2.5 py-1 cursor-pointer"
													>
														Editar
													</button>
													<button
														type="button"
														onclick={() => (productToDelete = product)}
														class="font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[#E03E2D] border border-[var(--border-hairline)] hover:border-[#E03E2D] px-2.5 py-1 cursor-pointer"
													>
														Excluir
													</button>
												</div>
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>

						<!-- Mobile List -->
						<div class="md:hidden divide-y divide-[var(--border-hairline)]">
							{#each paginatedProducts as product (product.id)}
								<div class="p-4 flex gap-3 items-start">
									{#if product.image_1}
										<button
											type="button"
											onclick={() => (lightboxImage = product.image_1)}
											class="w-16 h-20 bg-[var(--bg-sheet)] border border-[var(--border-hairline)] shrink-0 overflow-hidden"
										>
											<img src={product.image_1} alt={product.title} class="w-full h-full object-cover" />
										</button>
									{/if}
									<div class="flex-1 min-w-0 space-y-1.5">
										<div class="flex items-center justify-between gap-2">
											<span class="font-mono-tech text-[10px] text-[var(--ink-secondary)]">
												#{product.id} · {getDisplayCategory(product.category)}
											</span>
											<span class="font-mono-tech text-xs text-[var(--ink-primary)]">
												{formatPrice(product.price)}
											</span>
										</div>
										<p class="text-sm font-medium text-[var(--ink-primary)] truncate">{product.title}</p>
										<div class="flex flex-wrap items-center gap-2 pt-1">
											<button
												type="button"
												onclick={() => toggleVisibility(product)}
												class="font-mono-tech text-[10px] uppercase px-2 py-1 border {product.is_visible
													? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--ink-primary)]'
													: 'bg-[var(--bg-sheet)] text-[var(--ink-secondary)] border-[var(--border-hairline)]'}"
											>
												{product.is_visible ? 'Visível' : 'Oculto'}
											</button>
											<button
												type="button"
												onclick={() => openEditForm(product)}
												class="font-mono-tech text-[10px] uppercase px-2 py-1 border border-[var(--border-hairline)] text-[var(--ink-primary)]"
											>
												Editar
											</button>
											<button
												type="button"
												onclick={() => (productToDelete = product)}
												class="font-mono-tech text-[10px] uppercase px-2 py-1 border border-[var(--border-hairline)] text-[#E03E2D]"
											>
												Excluir
											</button>
										</div>
									</div>
								</div>
							{/each}
						</div>

						<!-- Pagination -->
						{#if totalPages > 1}
							<div class="px-4 py-3 border-t border-[var(--border-hairline)] flex items-center justify-between">
								<button
									type="button"
									disabled={currentPage === 1}
									onclick={() => (currentPage = Math.max(1, currentPage - 1))}
									class="px-3 py-1.5 border border-[var(--border-hairline)] font-mono-tech text-xs text-[var(--ink-primary)] disabled:opacity-40 cursor-pointer"
								>
									← Anterior
								</button>
								<span class="font-mono-tech text-xs text-[var(--ink-secondary)]">
									Página {currentPage} de {totalPages}
								</span>
								<button
									type="button"
									disabled={currentPage === totalPages}
									onclick={() => (currentPage = Math.min(totalPages, currentPage + 1))}
									class="px-3 py-1.5 border border-[var(--border-hairline)] font-mono-tech text-xs text-[var(--ink-primary)] disabled:opacity-40 cursor-pointer"
								>
									Próxima →
								</button>
							</div>
						{/if}
					{/if}
				</div>
			{/if}
			{/if}
		</div>
	</div>
{/if}

<!-- Delete Modal -->
{#if productToDelete}
	<div
		class="fixed inset-0 z-[90] bg-[var(--backdrop-bg)]/80 flex items-center justify-center p-4"
		role="dialog"
		aria-modal="true"
	>
		<div class="bg-[var(--bg-surface)] border border-[var(--border-strong)] max-w-sm w-full p-6 space-y-4">
			<p class="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#E03E2D]">
				Confirmar exclusão
			</p>
			<h3 class="text-lg font-semibold text-[var(--ink-primary)]">
				Excluir "{productToDelete.title}"?
			</h3>
			<p class="text-xs text-[var(--ink-secondary)] leading-relaxed">
				O registro e suas fotografias no storage serão removidos permanentemente.
			</p>
			<div class="flex justify-end gap-2 pt-2">
				<button
					type="button"
					onclick={() => (productToDelete = null)}
					class="px-4 py-2 border border-[var(--border-hairline)] font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
				>
					Cancelar
				</button>
				<button
					type="button"
					onclick={confirmDelete}
					class="px-4 py-2 bg-[#E03E2D] text-white font-mono-tech text-xs font-semibold cursor-pointer"
				>
					Excluir definitivamente
				</button>
			</div>
		</div>
	</div>
{/if}

<!-- Image Lightbox -->
{#if lightboxImage}
	<div
		class="fixed inset-0 z-[95] bg-[var(--backdrop-bg)]/90 flex items-center justify-center p-4"
		role="dialog"
		aria-modal="true"
	>
		<button
			type="button"
			onclick={() => (lightboxImage = null)}
			class="fixed inset-0 cursor-default"
			aria-label="Fechar"
			tabindex="-1"
		></button>
		<button
			type="button"
			onclick={() => (lightboxImage = null)}
			class="fixed top-4 right-4 z-20 px-3 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-strong)] font-mono-tech text-xs text-[var(--ink-primary)] cursor-pointer"
		>
			Fechar ×
		</button>
		<img
			src={lightboxImage}
			alt="Visualização ampliada"
			class="relative z-10 max-w-full max-h-[88vh] object-contain border border-[var(--border-hairline)]"
		/>
	</div>
{/if}

<!-- Minimalist Toast -->
{#if toast}
	<div
		role="status"
		class="fixed bottom-5 right-5 z-[100] bg-[var(--bg-surface)] border border-[var(--border-hairline)] border-l-4 px-4 py-3 text-xs font-mono-tech text-[var(--ink-primary)] max-w-xs {toast.type ===
		'error'
			? 'border-l-[#E03E2D]'
			: 'border-l-[#1E5645]'}"
	>
		{toast.message}
	</div>
{/if}
