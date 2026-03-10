<script>
	import { fade, fly, slide, scale } from 'svelte/transition';
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { dndzone } from 'svelte-dnd-action';
	import { flip } from 'svelte/animate';

	export let data;
	export let form;

	// ── Auth ─────────────────────────────────────────────────────────────────
	let isAuthenticated = false;
	let isChecking = true;
	let passwordInput = '';
	let authError = false;
	let showPassword = false;

	// ── State ─────────────────────────────────────────────────────────────────
	// ── State ─────────────────────────────────────────────────────────────────
	let searchTerm = '';
	let catSearch = '';
	let selectedCategory = 'Todos';
	let visibilityFilter = 'all';
	let currentPage = 1;
	const itemsPerPage = 12;
	let adminTab = 'products'; // 'products' | 'sales'

	let showAddForm = false;
	let editingProduct = null;
	let isSubmitting = false;

	// ── Modals ─────────────────────────────────────────────────────────────────
	let showDeleteModal = false;
	let productToDelete = null;
	let showImageModal = false;
	let selectedImage = null;

	// ── Reorder ─────────────────────────────────────────────────────────────
	let isReordering = false;
	let reorderItems = [];
	let isSavingOrder = false;
	let lastFilterState = '';

	// ── AbacatePay panel ────────────────────────────────────────────────────
	let showAbacatePay = false;
	let abacateApiKey = '';

	// ── Image previews ──────────────────────────────────────────────────────
	let previewUrls = ['', '', ''];

	// ── Categories ──────────────────────────────────────────────────────────
	const categories = [
		'Todos',
		'Peças novas',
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
		'Calçados novos',
		'Importados 🇺🇸',
		'Vestidos românticos',
		'Vestidos festa',
		'Casacos',
		'Academia',
		'Bolsas',
		'Coisas de casa'
	];

	const shirtSizes = ['PP', 'P', 'M', 'G', 'GG', 'XGG'];
	const shoeSizes = ['33', '34', '35', '36', '37', '38', '39', '40', '41', '42', '43', '44'];
	const allSizes = [...shirtSizes, ...shoeSizes];

	onMount(() => {
		if (sessionStorage.getItem('admin_authenticated') === 'true') isAuthenticated = true;
		isChecking = false;
		const saved = localStorage.getItem('abacate_api_key');
		if (saved) abacateApiKey = saved;
	});

	async function hashString(str) {
		const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
		return Array.from(new Uint8Array(buf))
			.map((b) => b.toString(16).padStart(2, '0'))
			.join('');
	}

	async function handleLogin() {
		const h = await hashString(passwordInput.toLowerCase());
		if (h === '48b84784cebeafe121c45c3df3268b2aab2698e2ff4fff2d5465e217eeb71be5') {
			isAuthenticated = true;
			sessionStorage.setItem('admin_authenticated', 'true');
			authError = false;
		} else {
			authError = true;
			passwordInput = '';
			setTimeout(() => (authError = false), 2000);
		}
	}

	function promptDelete(id) {
		productToDelete = id;
		showDeleteModal = true;
	}
	function closeDeleteModal() {
		showDeleteModal = false;
		setTimeout(() => (productToDelete = null), 300);
	}
	function openImageModal(url) {
		selectedImage = url;
		showImageModal = true;
	}
	function closeImageModal() {
		showImageModal = false;
		setTimeout(() => (selectedImage = null), 300);
	}

	function startEdit(product) {
		editingProduct = { ...product };
		previewUrls = [product.image_1 || '', product.image_2 || '', product.image_3 || ''];
		showAddForm = true;
		setTimeout(() => document.querySelector('form')?.scrollIntoView({ behavior: 'smooth' }), 100);
	}

	function cancelEdit() {
		editingProduct = null;
		showAddForm = false;
		previewUrls = ['', '', ''];
	}

	function handleFilePreview(e, index) {
		const file = e.target.files?.[0];
		if (!file) return;
		const url = URL.createObjectURL(file);
		previewUrls[index] = url;
		previewUrls = [...previewUrls];
	}

	// ── Filtering & Pagination ───────────────────────────────────────────────
	$: visibleCategories = categories.filter((c) =>
		c.toLowerCase().includes(catSearch.toLowerCase())
	);

	$: filteredProducts = data.products.filter((p) => {
		const matchesSearch = p.title.toLowerCase().includes(searchTerm.toLowerCase());
		const matchesCategory = selectedCategory === 'Todos' || p.category === selectedCategory;
		const matchesVis =
			visibilityFilter === 'all'
				? true
				: visibilityFilter === 'visible'
					? p.is_visible
					: !p.is_visible;
		return matchesSearch && matchesCategory && matchesVis;
	});

	$: {
		if (searchTerm || selectedCategory || visibilityFilter) currentPage = 1;
	}
	$: totalPages = Math.ceil(filteredProducts.length / itemsPerPage);
	$: paginatedProducts = filteredProducts.slice(
		(currentPage - 1) * itemsPerPage,
		currentPage * itemsPerPage
	);

	function goToPage(page) {
		if (page >= 1 && page <= totalPages) {
			currentPage = page;
			document.getElementById('products-list')?.scrollIntoView({ behavior: 'smooth' });
		}
	}

	// ── Reorder ──────────────────────────────────────────────────────────────
	function toggleReorder() {
		isReordering = !isReordering;
		if (isReordering) {
			lastFilterState = JSON.stringify({ selectedCategory, searchTerm, visibilityFilter });
			reorderItems = [...filteredProducts]
				.filter((p) => p.is_visible)
				.sort((a, b) => (a.position || 0) - (b.position || 0));
		}
	}

	$: if (isReordering) {
		const cur = JSON.stringify({ selectedCategory, searchTerm, visibilityFilter });
		if (cur !== lastFilterState) {
			lastFilterState = cur;
			reorderItems = [...filteredProducts]
				.filter((p) => p.is_visible)
				.sort((a, b) => (a.position || 0) - (b.position || 0));
		}
	}

	function handleDndConsider(e) {
		reorderItems = e.detail.items;
	}
	function handleDndFinalize(e) {
		reorderItems = e.detail.items;
	}
	function transformDraggedElement(el) {
		el.style.opacity = '0.9';
		el.style.transform = 'scale(1.02)';
		el.style.zIndex = '10000';
	}

	async function saveOrder() {
		isSavingOrder = true;
		let allProducts = [...data.products].sort((a, b) => (a.position || 0) - (b.position || 0));
		if (allProducts.every((p) => !p.position)) allProducts.sort((a, b) => b.id - a.id);

		const reorderIds = new Set(reorderItems.map((i) => i.id));
		const indicesToUpdate = [];
		allProducts.forEach((item, idx) => {
			if (reorderIds.has(item.id)) indicesToUpdate.push(idx);
		});

		const updates = reorderItems.map((item, i) => ({ id: item.id, position: indicesToUpdate[i] }));

		try {
			document.getElementById('orderInput').value = JSON.stringify(updates);
			document.getElementById('saveOrderForm').requestSubmit();
		} catch {
			alert('Erro ao salvar a ordem.');
			isSavingOrder = false;
		}
	}

	// ── Form submission (heic + progress) ────────────────────────────────────
	const handleSubmit = async ({ formData, cancel }) => {
		isSubmitting = true;
		const heic2any = (await import('heic2any')).default;

		const processFile = async (fieldName) => {
			const file = formData.get(fieldName);
			if (file && file.size > 0 && /\.(heic|heif)$/i.test(file.name)) {
				try {
					const blob = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.8 });
					const converted = Array.isArray(blob) ? blob[0] : blob;
					formData.set(
						fieldName,
						new File([converted], file.name.replace(/\.(heic|heif)$/i, '.jpg'), {
							type: 'image/jpeg'
						})
					);
				} catch {
					alert(`Erro ao converter ${file.name}. Use JPG ou PNG.`);
					cancel();
					isSubmitting = false;
				}
			}
		};

		await processFile('image_1');
		await processFile('image_2');
		await processFile('image_3');

		return async ({ update }) => {
			await update();
			isSubmitting = false;
			showAddForm = false;
			editingProduct = null;
			previewUrls = ['', '', ''];
		};
	};

	function saveAbacateKey() {
		localStorage.setItem('abacate_api_key', abacateApiKey);
		alert('Chave salva localmente!');
	}
</script>

{#if isChecking}
	<div class="min-h-screen bg-gray-50"></div>
{:else if !isAuthenticated}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-deep-forest)]"
		in:fade
	>
		<div
			class="absolute inset-0 opacity-10 pointer-events-none"
			style="background-image: radial-gradient(#fff 1px, transparent 1px); background-size: 30px 30px;"
		></div>
		<div
			class="bg-white/95 p-10 rounded-3xl shadow-2xl max-w-md w-full mx-4 text-center relative overflow-hidden"
			in:scale={{ start: 0.95, duration: 400 }}
		>
			<div
				class="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-[var(--color-sunset-orange)] to-[var(--color-deep-forest)]"
			></div>
			<h2 class="font-display text-3xl text-[var(--color-deep-forest)] mb-2 mt-4">A Garagem</h2>
			<p class="text-gray-400 text-sm mb-8">Painel Admin</p>
			<form on:submit|preventDefault={handleLogin} class="space-y-4 relative">
				<div class="relative">
					<input
						type={showPassword ? 'text' : 'password'}
						bind:value={passwordInput}
						placeholder="Senha..."
						class="w-full px-6 py-4 rounded-xl border-2 border-gray-100 bg-gray-50 focus:bg-white focus:border-[var(--color-sunset-orange)] focus:ring-4 focus:ring-[var(--color-sunset-orange)]/10 outline-none text-center text-gray-900 text-xl tracking-widest transition-all pr-12 {authError
							? 'border-red-500 animate-pulse'
							: ''}"
						autofocus
					/>
					<button
						type="button"
						class="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition"
						on:click={() => (showPassword = !showPassword)}
						aria-label="Toggle senha"
					>
						{#if showPassword}
							<svg
								xmlns="http://www.w3.org/2000/svg"
								class="h-6 w-6"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
								><path
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
								></path></svg
							>
						{:else}
							<svg
								xmlns="http://www.w3.org/2000/svg"
								class="h-6 w-6"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
								><path
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
								></path><path
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
								></path></svg
							>
						{/if}
					</button>
				</div>
				<button
					type="submit"
					class="w-full bg-[var(--color-deep-forest)] hover:bg-[var(--color-sunset-orange)] text-white font-bold py-4 rounded-xl shadow-lg transition-all duration-300"
				>
					Entrar
				</button>
			</form>
			{#if authError}
				<p class="text-red-500 text-sm mt-4 font-bold" in:fly={{ y: 10 }}>
					Senha incorreta. Tente novamente.
				</p>
			{/if}
		</div>
	</div>
{:else}
	<div class="min-h-screen bg-gray-50 pb-20 admin-font" in:fade>
		<!-- Header -->
		<header
			class="bg-[var(--color-deep-forest)] text-[var(--color-cream)] py-4 px-4 shadow-lg sticky top-0 z-40"
		>
			<div class="max-w-6xl mx-auto flex justify-between items-center">
				<div>
					<h1 class="font-display text-xl md:text-2xl">A Garagem — Admin</h1>
					<p class="text-white/40 text-xs">{data.products.length} produtos cadastrados</p>
				</div>
				<div class="flex items-center gap-3">
					<button
						class="text-xs font-bold bg-white/10 hover:bg-white/20 px-3 py-2 rounded-full transition-colors"
						on:click={toggleReorder}
					>
						{isReordering ? '✕ Sair da Ordenação' : '↕ Ordenar'}
					</button>
					<a
						href="/"
						class="text-xs font-bold hover:text-[var(--color-sunset-orange)] transition-colors"
						>Ver Loja →</a
					>
				</div>
			</div>
		</header>

		<div class="max-w-6xl mx-auto p-4">
			<!-- Tab Switcher -->
			<div class="flex gap-2 mb-6 bg-white p-1 rounded-2xl shadow-sm border border-gray-100">
				<button
					class="flex-1 py-3 px-4 rounded-xl font-bold text-sm transition {adminTab === 'products'
						? 'bg-[var(--color-deep-forest)] text-white shadow-lg'
						: 'text-gray-400 hover:bg-gray-50'}"
					on:click={() => (adminTab = 'products')}
				>
					📦 Produtos
				</button>
				<button
					class="flex-1 py-3 px-4 rounded-xl font-bold text-sm transition {adminTab === 'sales'
						? 'bg-[var(--color-deep-forest)] text-white shadow-lg'
						: 'text-gray-400 hover:bg-gray-50'}"
					on:click={() => (adminTab = 'sales')}
				>
					💰 Vendas {data.sales.length > 0 ? `(${data.sales.length})` : ''}
				</button>
			</div>

			<!-- Feedback -->
			{#if form?.message}
				<div
					class="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 mb-4 rounded shadow"
					in:fly={{ y: -20 }}
				>
					<p class="font-bold">Atenção</p>
					<p>{form.message}</p>
				</div>
			{/if}
			{#if form?.success}
				<div
					class="bg-green-100 border-l-4 border-green-500 text-green-700 p-4 mb-4 rounded shadow"
					in:fly={{ y: -20 }}
				>
					<p class="font-bold">✅ Operação realizada com sucesso!</p>
				</div>
			{/if}

			{#if adminTab === 'products'}
				<!-- ── AbacatePay Section ──────────────────────────────────────── -->
				<div class="bg-white rounded-2xl shadow mb-4 overflow-hidden">
					<button
						class="w-full flex justify-between items-center px-5 py-4 hover:bg-gray-50 transition text-left"
						on:click={() => (showAbacatePay = !showAbacatePay)}
					>
						<div class="flex items-center gap-3">
							<span class="text-2xl">🥑</span>
							<div>
								<p class="font-bold text-[var(--color-deep-forest)]">AbacatePay</p>
								<p class="text-xs text-gray-400">Integração de pagamentos — configuração</p>
							</div>
						</div>
						<div class="flex items-center gap-2">
							<span class="text-xs font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full"
								>Em integração</span
							>
							<svg
								class="h-4 w-4 text-gray-400 transition-transform {showAbacatePay
									? 'rotate-180'
									: ''}"
								xmlns="http://www.w3.org/2000/svg"
								fill="none"
								viewBox="0 0 24 24"
								stroke="currentColor"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									stroke-width="2"
									d="M19 9l-7 7-7-7"
								/>
							</svg>
						</div>
					</button>
					{#if showAbacatePay}
						<div class="border-t border-gray-100 p-5 bg-gray-50/50" transition:slide>
							<div class="grid md:grid-cols-2 gap-4">
								<div>
									<p class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
										API Key (Produção)
									</p>
									<div class="flex gap-2">
										<input
											type="password"
											bind:value={abacateApiKey}
											placeholder="Sua chave AbacatePay..."
											class="flex-1 px-3 py-2.5 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-[var(--color-deep-forest)] font-mono"
										/>
										<button
											class="bg-[var(--color-deep-forest)] text-white px-4 rounded-lg text-sm font-bold hover:bg-[var(--color-sunset-orange)] transition"
											on:click={saveAbacateKey}
										>
											Salvar
										</button>
									</div>
								</div>
								<div>
									<p class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">
										Status
									</p>
									<div
										class="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-700"
									>
										⚠️ Integração pendente. Configure a API key e aguarde a ativação do webhook.
									</div>
								</div>
							</div>
							<div class="mt-4 bg-white rounded-xl border border-gray-200 p-4">
								<p class="font-bold text-gray-700 text-sm mb-2">Vendas recentes</p>
								<p class="text-gray-400 text-sm text-center py-6">
									Nenhuma venda registrada ainda.
								</p>
							</div>
						</div>
					{/if}
				</div>

				{#if isReordering}
					<!-- ── Reorder Mode ────────────────────────────────────────── -->
					<div class="bg-white rounded-2xl shadow-xl overflow-hidden mb-6 p-5" in:fade>
						<div class="flex justify-between items-center mb-5">
							<div>
								<h2 class="text-xl font-bold text-[var(--color-deep-forest)]">Ordenar Produtos</h2>
								<p class="text-gray-400 text-xs">Arraste para mudar a ordem na vitrine.</p>
							</div>
							<form
								method="POST"
								action="?/updateOrder"
								id="saveOrderForm"
								use:enhance={() => {
									isSavingOrder = true;
									return async ({ update, result }) => {
										await update();
										isSavingOrder = false;
										if (result.type === 'success') isReordering = false;
									};
								}}
							>
								<input type="hidden" name="order" id="orderInput" />
								<button
									type="button"
									on:click={saveOrder}
									class="bg-[var(--color-sunset-orange)] text-white font-bold py-2.5 px-6 rounded-full shadow transition hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50"
									disabled={isSavingOrder}
								>
									{isSavingOrder ? 'Salvando...' : 'Salvar Ordem'}
								</button>
							</form>
						</div>

						<div
							use:dndzone={{ items: reorderItems, flipDurationMs: 300, transformDraggedElement }}
							on:consider={handleDndConsider}
							on:finalize={handleDndFinalize}
							class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3"
						>
							{#each reorderItems as item (item.id)}
								<div
									class="bg-gray-50 rounded-xl border border-gray-200 cursor-move hover:border-[var(--color-sunset-orange)] transition overflow-hidden"
									animate:flip={{ duration: 300 }}
								>
									{#if item.image_1}
										<img
											src={item.image_1}
											alt={item.title}
											class="w-full aspect-[3/4] object-cover"
										/>
									{:else}
										<div
											class="w-full aspect-[3/4] bg-gray-200 flex items-center justify-center text-gray-400 text-xs"
										>
											Sem foto
										</div>
									{/if}
									<div class="p-2">
										<p class="font-bold text-xs text-[var(--color-deep-forest)] truncate">
											{item.title}
										</p>
										<p class="text-xs text-gray-400">{item.category}</p>
									</div>
								</div>
							{/each}
						</div>
					</div>
				{:else}
					<!-- ── Add / Edit Form ─────────────────────────────────────── -->
					<div class="bg-white rounded-2xl shadow overflow-hidden mb-4">
						<button
							class="w-full flex justify-between items-center p-5 hover:bg-gray-50 transition text-left"
							on:click={() => {
								showAddForm = !showAddForm;
								if (!showAddForm) {
									editingProduct = null;
									previewUrls = ['', '', ''];
								}
							}}
						>
							<div>
								<h2 class="text-lg font-bold text-[var(--color-deep-forest)]">
									{showAddForm
										? editingProduct
											? '✏️ Editar Produto'
											: '➕ Novo Produto'
										: '➕ Adicionar Produto'}
								</h2>
								<p class="text-gray-400 text-xs mt-0.5">
									Clique para {showAddForm ? 'fechar' : 'abrir'} o formulário
								</p>
							</div>
							<div
								class="w-9 h-9 rounded-full bg-[var(--color-cream)] text-[var(--color-deep-forest)] flex items-center justify-center font-bold text-lg transition-transform {showAddForm
									? 'rotate-45'
									: ''}"
							>
								+
							</div>
						</button>

						{#if showAddForm}
							<div class="border-t border-gray-100" transition:slide>
								<form
									method="POST"
									action={editingProduct ? '?/update' : '?/create'}
									use:enhance={handleSubmit}
									enctype="multipart/form-data"
									class="p-5 space-y-5"
								>
									{#if editingProduct}
										<input type="hidden" name="id" value={editingProduct.id} />
									{/if}

									<!-- Images -->
									<div>
										<p class="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
											Imagens (convertidas para AVIF automaticamente)
										</p>
										<div class="grid grid-cols-3 gap-3">
											{#each [0, 1, 2] as idx}
												<label class="relative cursor-pointer group">
													<div
														class="aspect-[3/4] rounded-xl overflow-hidden border-2 border-dashed border-gray-200 group-hover:border-[var(--color-sunset-orange)] transition bg-gray-50 flex items-center justify-center"
													>
														{#if previewUrls[idx]}
															<img
																src={previewUrls[idx]}
																alt="Preview"
																class="w-full h-full object-cover"
															/>
														{:else}
															<div class="text-center text-gray-300">
																<svg
																	xmlns="http://www.w3.org/2000/svg"
																	class="h-8 w-8 mx-auto mb-1"
																	fill="none"
																	viewBox="0 0 24 24"
																	stroke="currentColor"
																>
																	<path
																		stroke-linecap="round"
																		stroke-linejoin="round"
																		stroke-width="1.5"
																		d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
																	/>
																</svg>
																<span class="text-xs"
																	>{idx === 0 ? 'Principal*' : `Foto ${idx + 1}`}</span
																>
															</div>
														{/if}
													</div>
													<input
														type="file"
														name="image_{idx + 1}"
														accept="image/*,.heic,.heif"
														required={idx === 0 && !editingProduct}
														class="hidden"
														on:change={(e) => handleFilePreview(e, idx)}
													/>
													{#if previewUrls[idx]}
														<div
															class="absolute inset-0 bg-[var(--color-sunset-orange)]/0 group-hover:bg-[var(--color-sunset-orange)]/10 rounded-xl transition flex items-center justify-center"
														>
															<span
																class="text-white opacity-0 group-hover:opacity-100 text-xs font-bold bg-black/50 px-2 py-1 rounded-lg transition"
																>Trocar</span
															>
														</div>
													{/if}
												</label>
											{/each}
										</div>
									</div>

									<!-- Row 1: Title -->
									<div>
										<label
											class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1"
											for="title">Título do Produto *</label
										>
										<input
											id="title"
											name="title"
											type="text"
											value={editingProduct?.title || ''}
											placeholder="Ex: Camisa Floral Vintage"
											required
											class="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[var(--color-deep-forest)] focus:ring-2 focus:ring-[var(--color-deep-forest)]/10 outline-none transition text-gray-800 placeholder-gray-300"
										/>
									</div>

									<!-- Row 2: Price + Category -->
									<div class="grid grid-cols-2 gap-3">
										<div>
											<label
												class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1"
												for="price">Preço *</label
											>
											<input
												id="price"
												name="price"
												type="text"
												value={editingProduct?.price || ''}
												placeholder="Ex: 45,00"
												required
												class="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[var(--color-deep-forest)] focus:ring-2 focus:ring-[var(--color-deep-forest)]/10 outline-none transition text-gray-800 placeholder-gray-300"
											/>
										</div>
										<div>
											<p
												class="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2"
											>
												Categoria *
											</p>
											<input
												type="text"
												bind:value={catSearch}
												placeholder="Buscar categoria..."
												class="w-full bg-gray-50 text-gray-800 placeholder-gray-400 rounded-lg px-3 py-2 text-xs border border-gray-200 focus:outline-none focus:border-[var(--color-deep-forest)] transition mb-2"
											/>
											<select
												id="category"
												name="category"
												value={editingProduct?.category || ''}
												required
												class="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[var(--color-deep-forest)] outline-none transition text-gray-800 bg-white"
											>
												<option value="" disabled selected={!editingProduct}>Selecione...</option>
												{#each visibleCategories.filter((c) => c !== 'Todos') as cat}
													<option value={cat} selected={editingProduct?.category === cat}
														>{cat}</option
													>
												{/each}
											</select>
										</div>
									</div>

									<!-- Description (optional) -->
									<div>
										<label
											class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1"
											for="description"
										>
											Descrição <span class="font-normal">(opcional)</span>
										</label>
										<textarea
											id="description"
											name="description"
											rows="3"
											placeholder="Tamanho, estado do produto, observações..."
											class="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[var(--color-deep-forest)] focus:ring-2 focus:ring-[var(--color-deep-forest)]/10 outline-none transition text-gray-800 placeholder-gray-300 resize-none"
											>{editingProduct?.description || ''}</textarea
										>
									</div>

									<!-- Details: size, color, width, length -->
									<div>
										<p class="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
											Detalhes do produto <span class="font-normal">(todos opcionais)</span>
										</p>
										<div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
											<div>
												<label
													class="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1"
													for="size">Tamanho (Opcional)</label
												>
												<select
													id="size"
													name="size"
													value={editingProduct?.size || ''}
													class="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:border-[var(--color-deep-forest)] outline-none text-sm text-gray-800 transition bg-white"
												>
													<option value="">Nenhum</option>
													<optgroup label="Roupas">
														{#each shirtSizes as sz}
															<option value={sz}>{sz}</option>
														{/each}
													</optgroup>
													<optgroup label="Calçados">
														{#each shoeSizes as sz}
															<option value={sz}>{sz}</option>
														{/each}
													</optgroup>
													<option value="Único">Único</option>
												</select>
											</div>
											<div>
												<label
													class="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1"
													for="color">Cor</label
												>
												<input
													id="color"
													name="color"
													type="text"
													value={editingProduct?.color || ''}
													placeholder="Azul escuro"
													class="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:border-[var(--color-deep-forest)] outline-none text-sm text-gray-800 transition placeholder-gray-300"
												/>
											</div>
											<div class="col-span-2">
												<label
													class="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1"
													for="origin_zip">CEP de Origem (Cidade)</label
												>
												<input
													id="origin_zip"
													name="origin_zip"
													type="text"
													value={editingProduct?.origin_zip || '69000-000'}
													placeholder="69000-000"
													class="w-full px-3 py-2.5 rounded-xl border border-gray-200 focus:border-[var(--color-deep-forest)] outline-none text-sm text-gray-800 transition placeholder-gray-300"
												/>
											</div>
										</div>
									</div>

									<!-- Stock / Quantity -->
									<div class="w-1/3 min-w-[120px]">
										<label
											class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1"
											for="quantity"
										>
											Quantidade <span class="font-normal">(Estoque)</span>
										</label>
										<input
											id="quantity"
											name="quantity"
											type="number"
											min="1"
											value={editingProduct?.quantity || 1}
											required
											class="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[var(--color-deep-forest)] focus:ring-2 focus:ring-[var(--color-deep-forest)]/10 outline-none transition text-gray-800"
										/>
									</div>

									<!-- Buy link -->
									<div>
										<label
											class="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1"
											for="buy_link">Link WhatsApp *</label
										>
										<input
											id="buy_link"
											name="buy_link"
											type="text"
											value={editingProduct?.buy_link || 'https://wa.me/5592981496477'}
											required
											class="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-[var(--color-deep-forest)] outline-none transition text-gray-800 font-mono text-sm placeholder-gray-300"
										/>
									</div>

									<!-- Actions -->
									<div class="flex items-center justify-between pt-2">
										{#if editingProduct}
											<button
												type="button"
												on:click={cancelEdit}
												class="text-sm text-red-400 hover:text-red-600 font-bold transition"
											>
												✕ Cancelar edição
											</button>
										{:else}
											<div></div>
										{/if}
										<button
											type="submit"
											disabled={isSubmitting}
											class="bg-[var(--color-deep-forest)] hover:bg-[var(--color-sunset-orange)] text-white font-bold py-3 px-8 rounded-full shadow-lg transition-all hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed"
										>
											{isSubmitting
												? 'Salvando...'
												: editingProduct
													? 'Atualizar Produto'
													: 'Salvar Produto'}
										</button>
									</div>
								</form>
							</div>
						{/if}
					</div>

					<!-- ── Search & Filter ──────────────────────────────────────── -->
					<div
						class="bg-white rounded-xl shadow p-3 mb-4 flex flex-col sm:flex-row gap-3 sticky top-[64px] z-30 border border-gray-100"
					>
						<div class="relative flex-1">
							<span class="absolute inset-y-0 left-3 flex items-center text-gray-300">🔍</span>
							<input
								type="text"
								bind:value={searchTerm}
								placeholder="Buscar por nome..."
								class="w-full pl-9 pr-4 py-2.5 rounded-lg border border-gray-200 focus:border-[var(--color-deep-forest)] outline-none text-gray-700"
							/>
						</div>
						<div class="flex flex-col sm:flex-row gap-2 items-center">
							<input
								type="text"
								bind:value={catSearch}
								placeholder="Buscar categoria..."
								class="w-full sm:w-auto bg-gray-50 text-gray-800 placeholder-gray-400 rounded-lg px-3 py-2 text-sm border border-gray-200 focus:outline-none focus:border-[var(--color-deep-forest)] transition"
							/>
							<select
								bind:value={selectedCategory}
								class="w-full sm:w-44 px-4 py-2.5 rounded-lg border border-gray-200 focus:border-[var(--color-deep-forest)] outline-none bg-white text-gray-700"
							>
								<option value="Todos">Todos</option>
								{#each visibleCategories.filter((c) => c !== 'Todos') as cat}<option value={cat}
										>{cat}</option
									>{/each}
							</select>
						</div>
						<select
							bind:value={visibilityFilter}
							class="sm:w-44 px-4 py-2.5 rounded-lg border border-gray-200 focus:border-[var(--color-deep-forest)] outline-none bg-white text-gray-700"
						>
							<option value="all">Todos Status</option>
							<option value="visible">Visíveis</option>
							<option value="hidden">Ocultos</option>
						</select>
					</div>

					<!-- ── Products List ────────────────────────────────────────── -->
					<div id="products-list" class="bg-white shadow rounded-2xl overflow-hidden">
						<div class="px-5 py-4 border-b border-gray-100 flex justify-between items-center">
							<h2 class="font-bold text-[var(--color-deep-forest)]">
								Produtos Cadastrados
								<span class="text-sm font-normal text-gray-400 ml-1"
									>({filteredProducts.length})</span
								>
							</h2>
						</div>

						<!-- Desktop Table -->
						<div class="hidden md:block overflow-x-auto">
							<table class="w-full text-left border-collapse">
								<thead>
									<tr class="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider">
										<th class="px-5 py-3 font-bold">Produto</th>
										<th class="px-5 py-3 font-bold">Categoria</th>
										<th class="px-5 py-3 font-bold">Preço</th>
										<th class="px-5 py-3 font-bold text-center">Visível</th>
										<th class="px-5 py-3 font-bold text-right">Ações</th>
									</tr>
								</thead>
								<tbody class="divide-y divide-gray-100">
									{#each paginatedProducts as product (product.id)}
										<tr class="hover:bg-gray-50 transition group">
											<td class="px-5 py-3">
												<div class="flex items-center gap-3">
													<div class="flex -space-x-3 hover:space-x-0.5 transition-all">
														{#each [product.image_1, product.image_2, product.image_3].filter(Boolean) as img, i}
															<button
																type="button"
																class="h-10 w-10 rounded-lg overflow-hidden ring-2 ring-white z-{30 -
																	i *
																		10} hover:ring-[var(--color-sunset-orange)] transition cursor-pointer"
																on:click={() => openImageModal(img)}
															>
																<img
																	src={img}
																	alt={product.title}
																	class="h-full w-full object-cover"
																/>
															</button>
														{/each}
													</div>
													<span class="font-medium text-gray-900 text-sm">{product.title}</span>
												</div>
											</td>
											<td class="px-5 py-3">
												<span
													class="px-2 py-0.5 rounded-full text-xs font-bold bg-[var(--color-cream)] text-[var(--color-deep-forest)]"
													>{product.category}</span
												>
											</td>
											<td class="px-5 py-3 font-bold text-[var(--color-sunset-orange)]"
												>{product.price}</td
											>
											<td class="px-5 py-3 text-center">
												<form
													method="POST"
													action="?/toggleVisibility"
													use:enhance
													class="inline-block"
												>
													<input type="hidden" name="id" value={product.id} />
													<input type="hidden" name="is_visible" value={product.is_visible} />
													<button
														type="submit"
														aria-label="Alterar visibilidade"
														class="relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none {product.is_visible
															? 'bg-[var(--color-deep-forest)]'
															: 'bg-gray-200'}"
													>
														<span
															class="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform shadow {product.is_visible
																? 'translate-x-4'
																: 'translate-x-1'}"
														></span>
													</button>
												</form>
											</td>
											<td class="px-5 py-3 text-right">
												<button
													on:click={() => startEdit(product)}
													class="text-gray-300 hover:text-[var(--color-sunset-orange)] transition p-1.5 rounded-lg hover:bg-orange-50 mr-1"
													title="Editar"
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
															d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
														/>
													</svg>
												</button>
												<button
													on:click={() => promptDelete(product.id)}
													class="text-gray-300 hover:text-red-500 transition p-1.5 rounded-lg hover:bg-red-50"
													title="Excluir"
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
															d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
														/>
													</svg>
												</button>
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>

						<!-- Mobile Cards -->
						<div class="md:hidden divide-y divide-gray-100">
							{#each paginatedProducts as product (product.id)}
								<div class="p-4 flex gap-3 items-start" in:fly={{ y: 10, duration: 200 }}>
									{#if product.image_1}
										<button
											type="button"
											class="h-20 w-20 rounded-xl overflow-hidden shrink-0 cursor-pointer"
											on:click={() => openImageModal(product.image_1)}
										>
											<img
												src={product.image_1}
												alt={product.title}
												class="h-full w-full object-cover"
											/>
										</button>
									{/if}
									<div class="flex-1 min-w-0">
										<div class="flex justify-between items-start">
											<span
												class="text-[10px] font-bold bg-[var(--color-cream)] text-[var(--color-deep-forest)] px-2 py-0.5 rounded-full"
												>{product.category}</span
											>
											<div class="flex gap-0.5">
												<button
													aria-label="Editar"
													on:click={() => startEdit(product)}
													class="text-gray-300 hover:text-[var(--color-sunset-orange)] p-1.5 transition"
												>
													<svg
														xmlns="http://www.w3.org/2000/svg"
														class="h-4 w-4"
														fill="none"
														viewBox="0 0 24 24"
														stroke="currentColor"
														><path
															stroke-linecap="round"
															stroke-linejoin="round"
															stroke-width="2"
															d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
														/></svg
													>
												</button>
												<button
													aria-label="Excluir"
													on:click={() => promptDelete(product.id)}
													class="text-gray-300 hover:text-red-500 p-1.5 transition"
												>
													<svg
														xmlns="http://www.w3.org/2000/svg"
														class="h-4 w-4"
														fill="none"
														viewBox="0 0 24 24"
														stroke="currentColor"
														><path
															stroke-linecap="round"
															stroke-linejoin="round"
															stroke-width="2"
															d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
														/></svg
													>
												</button>
											</div>
										</div>
										<p class="font-bold text-gray-900 text-sm mt-0.5 truncate">{product.title}</p>
										<p class="text-[var(--color-sunset-orange)] font-bold text-sm">
											{product.price}
										</p>
										<form
											method="POST"
											action="?/toggleVisibility"
											use:enhance
											class="flex items-center gap-2 mt-1"
										>
											<input type="hidden" name="id" value={product.id} />
											<input type="hidden" name="is_visible" value={product.is_visible} />
											<button
												type="submit"
												aria-label="Alterar visibilidade do produto"
												class="relative inline-flex h-5 w-9 items-center rounded-full transition-colors {product.is_visible
													? 'bg-[var(--color-deep-forest)]'
													: 'bg-gray-200'}"
											>
												<span
													class="inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform shadow {product.is_visible
														? 'translate-x-4'
														: 'translate-x-1'}"
												></span>
											</button>
											<span class="text-xs text-gray-400"
												>{product.is_visible ? 'Visível' : 'Oculto'}</span
											>
										</form>
									</div>
								</div>
							{/each}
						</div>

						{#if filteredProducts.length === 0}
							<div class="p-10 text-center text-gray-400">
								<p class="text-lg">Nenhum produto encontrado.</p>
							</div>
						{/if}

						{#if totalPages > 1}
							<div class="p-4 border-t border-gray-100 flex justify-center items-center gap-2">
								<button
									class="w-9 h-9 rounded-full bg-gray-100 font-bold disabled:opacity-40 hover:bg-gray-200 transition"
									on:click={() => goToPage(currentPage - 1)}
									disabled={currentPage === 1}>&lt;</button
								>
								<span class="text-sm font-bold text-gray-600 px-2"
									>Página {currentPage} de {totalPages}</span
								>
								<button
									class="w-9 h-9 rounded-full bg-gray-100 font-bold disabled:opacity-40 hover:bg-gray-200 transition"
									on:click={() => goToPage(currentPage + 1)}
									disabled={currentPage === totalPages}>&gt;</button
								>
							</div>
						{/if}
					</div>
				{/if}
			{:else}
				<!-- ── Sales View ────────────────────────────────────────── -->
				<div class="bg-white shadow rounded-2xl overflow-hidden" in:fade>
					<div class="px-5 py-4 border-b border-gray-100">
						<h2 class="font-bold text-[var(--color-deep-forest)]">Histórico de Vendas</h2>
					</div>
					<div class="overflow-x-auto">
						<table class="w-full text-left border-collapse">
							<thead>
								<tr class="bg-gray-50 text-gray-500 text-[10px] uppercase tracking-wider">
									<th class="px-5 py-3 font-bold">Data</th>
									<th class="px-5 py-3 font-bold">Cliente</th>
									<th class="px-5 py-3 font-bold">Produtos</th>
									<th class="px-5 py-3 font-bold text-right">Total</th>
								</tr>
							</thead>
							<tbody class="divide-y divide-gray-100">
								{#each data.sales as sale}
									<tr class="hover:bg-gray-50 transition text-sm">
										<td class="px-5 py-4 text-gray-400">
											{new Date(sale.created_at).toLocaleDateString()}
										</td>
										<td class="px-5 py-4 text-[10px] md:text-sm">
											<p class="font-bold text-gray-900">{sale.customer_name}</p>
											<p class="text-xs text-gray-400">{sale.customer_phone}</p>
										</td>
										<td class="px-5 py-4">
											<div class="flex flex-col gap-1">
												{#each sale.items as item}
													<span class="text-xs text-gray-600">
														{item.qty}x {item.title}
													</span>
												{/each}
											</div>
										</td>
										<td class="px-5 py-4 text-right">
											<p class="font-bold text-[var(--color-sunset-orange)]">
												R$ {sale.total_amount.toFixed(2)}
											</p>
											<p class="text-[10px] text-gray-400">Frete: R$ {sale.delivery_fee}</p>
										</td>
									</tr>
								{/each}
								{#if data.sales.length === 0}
									<tr>
										<td colspan="4" class="px-5 py-10 text-center text-gray-400 text-sm">
											Nenhuma venda registrada ainda.
										</td>
									</tr>
								{/if}
							</tbody>
						</table>
					</div>
				</div>
			{/if}
		</div>

		<!-- Delete Modal -->
		{#if showDeleteModal}
			<div
				class="fixed inset-0 z-[60] flex items-center justify-center bg-black/50"
				transition:fade
			>
				<div
					class="bg-white p-6 rounded-2xl shadow-2xl max-w-sm w-full mx-4 text-center"
					transition:scale
				>
					<h3 class="font-bold text-xl text-gray-900 mb-2">Excluir Produto?</h3>
					<p class="text-gray-500 mb-6 text-sm">Essa ação não pode ser desfeita.</p>
					<div class="flex gap-3 justify-center">
						<button
							on:click={closeDeleteModal}
							class="px-5 py-2.5 rounded-full border border-gray-200 text-gray-600 font-bold hover:bg-gray-50 transition"
							>Cancelar</button
						>
						<form method="POST" action="?/delete" use:enhance>
							<input type="hidden" name="id" value={productToDelete} />
							<button
								type="submit"
								on:click={closeDeleteModal}
								class="px-5 py-2.5 rounded-full bg-red-500 text-white font-bold hover:bg-red-600 transition shadow"
								>Excluir</button
							>
						</form>
					</div>
				</div>
			</div>
		{/if}

		<!-- Image Modal -->
		{#if showImageModal && selectedImage}
			<div
				class="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4"
				transition:fade
				role="button"
				tabindex="0"
				on:click|self={closeImageModal}
				on:keydown={(e) => {
					if (e.key === 'Escape' || e.key === 'Enter') closeImageModal();
				}}
			>
				<button
					aria-label="Fechar"
					on:click={closeImageModal}
					class="absolute top-4 right-4 text-white/70 hover:text-white p-2"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						class="h-7 w-7"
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
				<img
					src={selectedImage}
					alt="Visualização"
					class="max-w-full max-h-[88vh] object-contain rounded-xl shadow-2xl"
					in:scale={{ start: 0.9, duration: 300 }}
				/>
			</div>
		{/if}
	</div>
{/if}

<style>
	:global(.admin-font) {
		font-family: 'Inter', 'Helvetica Neue', Arial, sans-serif;
	}
</style>
