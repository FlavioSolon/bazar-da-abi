<script lang="ts">
	import type { Product } from '../../lib/catalog';
	import {
		CANONICAL_CATEGORIES,
		DEFAULT_WHATSAPP_NUMBER,
		SHIRT_SIZES,
		SHOE_SIZES,
		normalizeCategoryKey,
		parseProductCategories,
		serializeProductCategories
	} from '../../lib/catalog';
	import {
		DEFAULT_STORE_SETTINGS,
		formatCep,
		type PublicStoreSettings
	} from '../../lib/checkout';
	import ImageCropperModal from './ImageCropperModal.svelte';

	interface Props {
		editingProduct?: Product | null;
		categories?: string[];
		storeSettings?: PublicStoreSettings;
		onCancel: () => void;
		onSaved: (product: Product, isEdit: boolean) => void;
		onError: (msg: string) => void;
	}

	let {
		editingProduct = null,
		categories = [...CANONICAL_CATEGORIES],
		storeSettings = DEFAULT_STORE_SETTINGS,
		onCancel,
		onSaved,
		onError
	}: Props = $props();

	let title = $state('');
	let price = $state('');
	let selectedCategories = $state<string[]>([]);
	let catSearch = $state('');
	let description = $state('');
	let size = $state('');
	let color = $state('');
	let width = $state('');
	let length_cm = $state('');
	let quantity = $state(1);
	let origin_zip = $state('69093-415');
	let allow_local_delivery = $state(true);
	let allow_national_shipping = $state(false);
	let weight_g = $state('');
	let package_width_cm = $state('');
	let package_height_cm = $state('');
	let package_length_cm = $state('');
	let buy_link = $state(`https://wa.me/${DEFAULT_WHATSAPP_NUMBER}`);

	let previewUrls = $state<[string, string, string]>(['', '', '']);
	let selectedFiles = $state<[File | null, File | null, File | null]>([null, null, null]);
	let removeSlots = $state<[boolean, boolean, boolean]>([false, false, false]);
	let croppedSlots = $state<[boolean, boolean, boolean]>([false, false, false]);
	let cropSlot = $state<0 | 1 | 2 | null>(null);
	let cropSourceUrl = $state('');
	let cropFileName = $state('imagem.webp');
	let convertingHeic = $state(false);
	let isSubmitting = $state(false);

	$effect(() => {
		if (editingProduct) {
			title = editingProduct.title || '';
			price = editingProduct.price || '';
			selectedCategories = parseProductCategories(editingProduct.category);
			description = editingProduct.description || '';
			size = editingProduct.size || '';
			color = editingProduct.color || '';
			width = editingProduct.width || '';
			length_cm = editingProduct.length_cm || '';
			quantity = editingProduct.quantity ?? 1;
			origin_zip = formatCep(editingProduct.origin_cep || editingProduct.origin_zip || storeSettings.defaultOriginCep);
			allow_local_delivery = editingProduct.allow_local_delivery !== false;
			allow_national_shipping = editingProduct.allow_national_shipping === true;
			weight_g = editingProduct.weight_g ? String(editingProduct.weight_g) : '';
			package_width_cm = editingProduct.package_width_cm ? String(editingProduct.package_width_cm) : '';
			package_height_cm = editingProduct.package_height_cm ? String(editingProduct.package_height_cm) : '';
			package_length_cm = editingProduct.package_length_cm ? String(editingProduct.package_length_cm) : '';
			buy_link = editingProduct.buy_link || `https://wa.me/${DEFAULT_WHATSAPP_NUMBER}`;
			previewUrls = [
				editingProduct.image_1 || '',
				editingProduct.image_2 || '',
				editingProduct.image_3 || ''
			];
			selectedFiles = [null, null, null];
			removeSlots = [false, false, false];
			croppedSlots = [false, false, false];
			cropSlot = null;
			cropSourceUrl = '';
		} else {
			title = '';
			price = '';
			selectedCategories = [];
			description = '';
			size = '';
			color = '';
			width = '';
			length_cm = '';
			quantity = 1;
			origin_zip = formatCep(storeSettings.defaultOriginCep);
			allow_local_delivery = true;
			allow_national_shipping = false;
			weight_g = '';
			package_width_cm = '';
			package_height_cm = '';
			package_length_cm = '';
			buy_link = `https://wa.me/${DEFAULT_WHATSAPP_NUMBER}`;
			previewUrls = ['', '', ''];
			selectedFiles = [null, null, null];
			removeSlots = [false, false, false];
			croppedSlots = [false, false, false];
			cropSlot = null;
			cropSourceUrl = '';
		}
	});

	let formCategories = $derived.by(() => {
		const base = categories.length > 0 ? categories : ([...CANONICAL_CATEGORIES] as string[]);
		const seen = new Set<string>();
		const list: string[] = [];
		for (const c of [...selectedCategories, ...base]) {
			const key = normalizeCategoryKey(c);
			if (!key || seen.has(key)) continue;
			seen.add(key);
			list.push(c);
		}
		const q = catSearch.trim().toLowerCase();
		if (!q) return list;
		return list.filter((c) => c.toLowerCase().includes(q));
	});

	function isCategorySelected(cat: string): boolean {
		const target = normalizeCategoryKey(cat);
		return selectedCategories.some((c) => normalizeCategoryKey(c) === target);
	}

	function toggleCategory(cat: string) {
		const target = normalizeCategoryKey(cat);
		if (selectedCategories.some((c) => normalizeCategoryKey(c) === target)) {
			selectedCategories = selectedCategories.filter((c) => normalizeCategoryKey(c) !== target);
		} else {
			selectedCategories = [...selectedCategories, cat];
		}
	}

	function removeCategory(cat: string) {
		const target = normalizeCategoryKey(cat);
		selectedCategories = selectedCategories.filter((c) => normalizeCategoryKey(c) !== target);
	}

	function openCropperForSlot(idx: 0 | 1 | 2) {
		const url = previewUrls[idx];
		if (!url) return;
		cropSlot = idx;
		cropSourceUrl = url;
		cropFileName = selectedFiles[idx]?.name || `peca-${editingProduct?.id || 'nova'}-foto-${idx + 1}.webp`;
	}

	function handleCropCancel() {
		cropSlot = null;
		cropSourceUrl = '';
	}

	function handleCropApply(croppedFile: File, newPreviewUrl: string) {
		if (cropSlot === null) return;
		const idx = cropSlot;
		selectedFiles[idx] = croppedFile;
		selectedFiles = [...selectedFiles] as [File | null, File | null, File | null];
		previewUrls[idx] = newPreviewUrl;
		previewUrls = [...previewUrls] as [string, string, string];
		removeSlots[idx] = false;
		croppedSlots[idx] = true;
		croppedSlots = [...croppedSlots] as [boolean, boolean, boolean];
		cropSlot = null;
		cropSourceUrl = '';
	}

	async function handleFileChange(e: Event, idx: 0 | 1 | 2) {
		const input = e.currentTarget as HTMLInputElement;
		const rawFile = input.files?.[0];
		input.value = '';
		if (!rawFile) return;

		let fileToUse: File = rawFile;
		if (/\.(heic|heif)$/i.test(rawFile.name)) {
			convertingHeic = true;
			try {
				const converted = await maybeConvertHeic(rawFile);
				if (converted) fileToUse = converted;
			} catch (err) {
				console.error(err);
				onError('Não foi possível converter a foto HEIC. Tente enviar em JPG ou PNG.');
				convertingHeic = false;
				return;
			}
			convertingHeic = false;
		}

		const nextUrl = URL.createObjectURL(fileToUse);
		selectedFiles[idx] = fileToUse;
		selectedFiles = [...selectedFiles] as [File | null, File | null, File | null];
		removeSlots[idx] = false;
		croppedSlots[idx] = false;
		croppedSlots = [...croppedSlots] as [boolean, boolean, boolean];
		previewUrls[idx] = nextUrl;
		previewUrls = [...previewUrls] as [string, string, string];

		// Auto-open Zoom & Cropper right after picking a new image
		cropSlot = idx;
		cropSourceUrl = nextUrl;
		cropFileName = fileToUse.name;
	}

	function clearOptionalImage(idx: 1 | 2) {
		selectedFiles[idx] = null;
		selectedFiles = [...selectedFiles] as [File | null, File | null, File | null];
		previewUrls[idx] = '';
		previewUrls = [...previewUrls] as [string, string, string];
		croppedSlots[idx] = false;
		croppedSlots = [...croppedSlots] as [boolean, boolean, boolean];
		removeSlots[idx] = true;
	}

	async function maybeConvertHeic(file: File | null): Promise<File | null> {
		if (!file) return null;
		if (!/\.(heic|heif)$/i.test(file.name)) return file;
		const mod = await import('heic2any');
		const heic2any = mod.default;
		const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.8 });
		const blob = Array.isArray(converted) ? converted[0] : converted;
		return new File([blob], file.name.replace(/\.(heic|heif)$/i, '.jpg'), {
			type: 'image/jpeg'
		});
	}

	async function optimizeImageForUpload(file: File): Promise<File> {
		try {
			const maxW = 1000;
			const maxH = 1250;
			let sourceWidth = 0;
			let sourceHeight = 0;
			let drawSource: CanvasImageSource;
			let cleanup: (() => void) | null = null;

			if (typeof createImageBitmap === 'function') {
				let bitmap: ImageBitmap;
				try {
					bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
				} catch {
					bitmap = await createImageBitmap(file);
				}
				sourceWidth = bitmap.width;
				sourceHeight = bitmap.height;
				drawSource = bitmap;
				cleanup = () => bitmap.close();
			} else {
				const objUrl = URL.createObjectURL(file);
				const img = await new Promise<HTMLImageElement>((resolve, reject) => {
					const el = new Image();
					el.onload = () => resolve(el);
					el.onerror = reject;
					el.src = objUrl;
				});
				sourceWidth = img.naturalWidth;
				sourceHeight = img.naturalHeight;
				drawSource = img;
				cleanup = () => URL.revokeObjectURL(objUrl);
			}

			const scale = Math.min(1, maxW / sourceWidth, maxH / sourceHeight);
			const targetW = Math.max(1, Math.round(sourceWidth * scale));
			const targetH = Math.max(1, Math.round(sourceHeight * scale));

			const canvas = document.createElement('canvas');
			canvas.width = targetW;
			canvas.height = targetH;
			const ctx = canvas.getContext('2d');
			if (!ctx) {
				cleanup?.();
				return file;
			}
			ctx.drawImage(drawSource, 0, 0, targetW, targetH);
			cleanup?.();

			const encode = (mime: string, quality: number) =>
				new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

			let blob = await encode('image/webp', 0.8);
			let outExt = 'webp';
			let outMime = 'image/webp';
			if (!blob || blob.size === 0 || blob.type !== 'image/webp') {
				blob = await encode('image/jpeg', 0.82);
				outExt = 'jpg';
				outMime = 'image/jpeg';
			}

			// Release backing bitmap memory promptly on iOS WebKit
			canvas.width = 0;
			canvas.height = 0;

			if (!blob || blob.size === 0) return file;
			if (blob.size >= file.size && scale === 1) return file;

			const baseName = file.name.replace(/\.[^.]+$/, '') || 'imagem';
			return new File([blob], `${baseName}.${outExt}`, { type: outMime });
		} catch {
			return file;
		}
	}

	async function parseApiJson<T>(res: Response): Promise<T | null> {
		const raw = await res.text();
		if (!raw) return null;
		try {
			return JSON.parse(raw) as T;
		} catch {
			return null;
		}
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (isSubmitting) return;

		const serializedCategory = serializeProductCategories(selectedCategories);
		if (!title.trim() || !price.trim() || !serializedCategory || !buy_link.trim()) {
			onError('Preencha todos os campos obrigatórios (incluindo ao menos uma categoria).');
			return;
		}
		if (!editingProduct && !selectedFiles[0]) {
			onError('A imagem principal é obrigatória.');
			return;
		}

		isSubmitting = true;
		try {
			const fd = new FormData();
			fd.set('title', title.trim());
			fd.set('price', price.trim());
			fd.set('category', serializedCategory);
			fd.set('description', description.trim());
			fd.set('size', size);
			fd.set('color', color.trim());
			fd.set('width', width.trim());
			fd.set('length_cm', length_cm.trim());
			fd.set('quantity', String(quantity));
			fd.set('origin_zip', origin_zip.trim() || formatCep(storeSettings.defaultOriginCep));
			fd.set('origin_cep', (origin_zip.trim() || storeSettings.defaultOriginCep).replace(/\D/g, ''));
			fd.set('allow_local_delivery', String(allow_local_delivery));
			fd.set('allow_national_shipping', String(allow_national_shipping));
			if (weight_g.trim()) fd.set('weight_g', weight_g.trim());
			if (package_width_cm.trim()) fd.set('package_width_cm', package_width_cm.trim());
			if (package_height_cm.trim()) fd.set('package_height_cm', package_height_cm.trim());
			if (package_length_cm.trim()) fd.set('package_length_cm', package_length_cm.trim());
			fd.set('buy_link', buy_link.trim());

			for (const idx of [0, 1, 2] as const) {
				if (selectedFiles[idx]) {
					if (croppedSlots[idx]) {
						fd.set(`image_${idx + 1}`, selectedFiles[idx]!);
					} else {
						const converted = await maybeConvertHeic(selectedFiles[idx]);
						if (converted) {
							const optimized = await optimizeImageForUpload(converted);
							fd.set(`image_${idx + 1}`, optimized);
						}
					}
				}
			}

			if (editingProduct) {
				if (removeSlots[1]) fd.set('remove_image_2', 'true');
				if (removeSlots[2]) fd.set('remove_image_3', 'true');
			}

			const endpoint = editingProduct
				? `/api/admin/products/${editingProduct.id}`
				: '/api/admin/products';
			const method = editingProduct ? 'PUT' : 'POST';

			const res = await fetch(endpoint, { method, body: fd });
			const json = await parseApiJson<{ product?: Product; error?: string }>(res);

			if (!res.ok || !json?.product) {
				const fallbackErr =
					res.status === 413
						? 'Imagens muito grandes para o servidor. Tente enviar fotos menores.'
						: `Erro ao salvar peça (HTTP ${res.status}).`;
				onError(json?.error || fallbackErr);
				return;
			}

			onSaved(json.product, Boolean(editingProduct));
		} catch (err) {
			console.error(err);
			onError('Erro ao processar imagens ou enviar formulário.');
		} finally {
			isSubmitting = false;
		}
	}
</script>

<form
	onsubmit={handleSubmit}
	class="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-6 mb-6"
>
	<div class="flex items-center justify-between border-b border-[var(--border-hairline)] pb-4">
		<div>
			<p class="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[var(--ink-secondary)]">
				{editingProduct ? `Editando #${editingProduct.id}` : 'Novo registro'}
			</p>
			<h2 class="text-lg font-semibold text-[var(--ink-primary)]">
				{editingProduct ? editingProduct.title : 'Cadastrar Peça no Acervo'}
			</h2>
		</div>

		<button
			type="button"
			onclick={onCancel}
			class="font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border border-[var(--border-hairline)] px-3 py-1.5 cursor-pointer"
		>
			Cancelar ×
		</button>
	</div>

	<!-- Images -->
	<div class="space-y-2">
		<p class="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
			Fotografias (com zoom e recorte · convertidas para WEBP automaticamente)
		</p>
		{#if convertingHeic}
			<p class="font-mono-tech text-[11px] text-[var(--ink-secondary)]">
				Convertendo imagem HEIC...
			</p>
		{/if}
		<div class="grid grid-cols-3 gap-3 max-w-xl">
			{#each [0, 1, 2] as idx}
				{@const slotIdx = idx as 0 | 1 | 2}
				<div class="relative">
					<label class="block cursor-pointer group">
						<div
							class="aspect-[4/5] bg-[var(--bg-sheet)] border border-dashed border-[var(--border-strong)] group-hover:border-[var(--ink-primary)] transition-colors overflow-hidden flex items-center justify-center relative"
						>
							{#if previewUrls[slotIdx]}
								<img
									src={previewUrls[slotIdx]}
									alt={`Preview ${slotIdx + 1}`}
									class="w-full h-full object-cover object-top"
								/>
								<span
									class="absolute bottom-2 right-2 bg-[var(--badge-overlay-bg)] border border-[var(--border-strong)] px-2 py-0.5 font-mono-tech text-[10px] text-[var(--ink-primary)] opacity-0 group-hover:opacity-100 transition-opacity"
								>
									Trocar
								</span>
							{:else}
								<div class="text-center px-2">
									<span class="block font-mono-tech text-sm text-[var(--ink-muted)] mb-1">+</span>
									<span class="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-secondary)]">
										{slotIdx === 0 ? 'Principal *' : `Foto ${slotIdx + 1}`}
									</span>
								</div>
							{/if}
						</div>
						<input
							type="file"
							accept="image/*,.heic,.heif"
							class="hidden"
							onchange={(e) => handleFileChange(e, slotIdx)}
						/>
					</label>

					{#if previewUrls[slotIdx]}
						<button
							type="button"
							onclick={() => openCropperForSlot(slotIdx)}
							class="mt-1 w-full py-1 font-mono-tech text-[10px] text-[var(--ink-primary)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-strong)] bg-[var(--bg-sheet)] cursor-pointer"
						>
							Recortar / Zoom
						</button>
					{/if}

					{#if slotIdx > 0 && previewUrls[slotIdx] && editingProduct}
						<button
							type="button"
							onclick={() => clearOptionalImage(slotIdx as 1 | 2)}
							class="mt-1 w-full py-1 font-mono-tech text-[10px] text-[var(--ink-secondary)] hover:text-[#E03E2D] border border-[var(--border-hairline)] bg-[var(--bg-sheet)] cursor-pointer"
						>
							Remover foto
						</button>
					{/if}
				</div>
			{/each}
		</div>
	</div>

	<!-- Primary Row -->
	<div class="grid grid-cols-1 md:grid-cols-12 gap-4">
		<div class="md:col-span-6 space-y-1.5">
			<label for="adm-title" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
				Título da peça *
			</label>
			<input
				id="adm-title"
				type="text"
				bind:value={title}
				required
				placeholder="Ex: Camisa Linho Vintage"
				class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
			/>
		</div>

		<div class="md:col-span-3 space-y-1.5">
			<label for="adm-price" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
				Preço *
			</label>
			<input
				id="adm-price"
				type="text"
				bind:value={price}
				required
				placeholder="45,00"
				class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
			/>
		</div>

		<div class="md:col-span-3 space-y-1.5">
			<label for="adm-qty" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
				Quantidade *
			</label>
			<input
				id="adm-qty"
				type="number"
				min="0"
				bind:value={quantity}
				required
				class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] focus:outline-none"
			/>
		</div>
	</div>

	<!-- Category + Specs -->
	<div class="grid grid-cols-1 md:grid-cols-12 gap-4">
		<div class="md:col-span-6 space-y-2">
			<div class="flex items-center justify-between gap-2">
				<span class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
					Categorias *
				</span>
				<span class="font-mono-tech text-[10px] text-[var(--ink-muted)] tabular-nums">
					{selectedCategories.length} {selectedCategories.length === 1 ? 'selecionada' : 'selecionadas'}
				</span>
			</div>

			{#if selectedCategories.length > 0}
				<div class="flex flex-wrap gap-1.5">
					{#each selectedCategories as selCat, selIdx (normalizeCategoryKey(selCat))}
						<button
							type="button"
							onclick={() => removeCategory(selCat)}
							aria-label={`Remover categoria ${selCat}`}
							class="inline-flex items-center gap-1.5 px-2 py-1 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-mono-tech text-[11px] cursor-pointer"
						>
							<span>{selCat}{selIdx === 0 && selectedCategories.length > 1 ? ' (principal)' : ''}</span>
							<span aria-hidden="true">×</span>
						</button>
					{/each}
				</div>
			{/if}

			<input
				type="text"
				bind:value={catSearch}
				placeholder="Filtrar categoria..."
				class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-1.5 text-xs text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
			/>

			<div
				class="max-h-36 overflow-y-auto bg-[var(--bg-sheet)] border border-[var(--border-hairline)] p-2 flex flex-wrap gap-1.5"
				role="group"
				aria-label="Selecionar categorias do produto"
			>
				{#each formCategories as cat (normalizeCategoryKey(cat))}
					{@const active = isCategorySelected(cat)}
					<button
						type="button"
						aria-pressed={active}
						onclick={() => toggleCategory(cat)}
						class="px-2 py-1 border font-mono-tech text-[11px] transition-colors cursor-pointer {active
							? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)] font-medium'
							: 'bg-transparent text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]'}"
					>
						{active ? '✓ ' : '+ '}{cat}
					</button>
				{/each}
				{#if formCategories.length === 0}
					<span class="font-mono-tech text-[11px] text-[var(--ink-muted)] px-1 py-1">
						Nenhuma categoria encontrada.
					</span>
				{/if}
			</div>
			<p class="font-mono-tech text-[10px] text-[var(--ink-muted)]">
				Selecione uma ou mais. A primeira escolhida é usada como categoria principal.
			</p>
		</div>

		<div class="md:col-span-6 grid grid-cols-2 gap-3 content-start">
			<div class="space-y-1.5">
				<label for="adm-size" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
					Tamanho
				</label>
				<select
					id="adm-size"
					bind:value={size}
					class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none"
				>
					<option value="">Nenhum</option>
					<optgroup label="Roupas">
						{#each SHIRT_SIZES as sz}
							<option value={sz}>{sz}</option>
						{/each}
					</optgroup>
					<optgroup label="Calçados">
						{#each SHOE_SIZES as sz}
							<option value={sz}>{sz}</option>
						{/each}
					</optgroup>
					<option value="Único">Único</option>
				</select>
			</div>

			<div class="space-y-1.5">
				<label for="adm-color" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
					Cor
				</label>
				<input
					id="adm-color"
					type="text"
					bind:value={color}
					placeholder="Preto / Cru"
					class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
				/>
			</div>

			<div class="space-y-1.5">
				<label for="adm-width" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
					Largura
				</label>
				<input
					id="adm-width"
					type="text"
					bind:value={width}
					placeholder="Ex: 52cm"
					class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
				/>
			</div>

			<div class="space-y-1.5">
				<label for="adm-len" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
					Comprimento
				</label>
				<input
					id="adm-len"
					type="text"
					bind:value={length_cm}
					placeholder="Ex: 70cm"
					class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
				/>
			</div>
		</div>
	</div>

	<!-- Description & Metadata -->
	<div class="grid grid-cols-1 md:grid-cols-12 gap-4">
		<div class="md:col-span-6 space-y-1.5">
			<label for="adm-desc" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
				Descrição / Estado da peça
			</label>
			<textarea
				id="adm-desc"
				rows="3"
				bind:value={description}
				placeholder="Detalhes de tecido, conservação ou medidas..."
				class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none resize-y"
			></textarea>
		</div>

		<div class="md:col-span-6 space-y-1.5">
			<label for="adm-wa" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
				Link WhatsApp *
			</label>
			<input
				id="adm-wa"
				type="text"
				bind:value={buy_link}
				required
				class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] focus:outline-none"
			/>
		</div>
	</div>

	<!-- Logistics & Origin (Checkout + Standby National/Split) -->
	<div class="border-t border-[var(--border-hairline)] pt-5 space-y-4">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<p class="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
				Logística e Origem
			</p>
			<span class="font-mono-tech text-[10px] text-[var(--ink-muted)]">
				Lançamento Manaus · Envio nacional &amp; parceiros em standby
			</span>
		</div>

		<div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
			<div class="md:col-span-3 space-y-1.5">
				<label for="adm-zip" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
					CEP de origem *
				</label>
				<input
					id="adm-zip"
					type="text"
					value={origin_zip}
					oninput={(e) => (origin_zip = formatCep((e.currentTarget as HTMLInputElement).value))}
					placeholder="69093-415"
					class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
				/>
			</div>

			<div class="md:col-span-4 space-y-1.5">
				<label for="adm-owner" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
					Origem do produto
				</label>
				<select
					id="adm-owner"
					class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] px-3 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none"
				>
					<option value="store" selected>A Garagem (Loja própria)</option>
					<option value="partner" disabled={!storeSettings.splitEnabled}>
						Parceiro (Standby — split desativado)
					</option>
				</select>
			</div>

			<div class="md:col-span-5 space-y-2.5 pt-1">
				<label class="flex items-start gap-2.5 cursor-pointer">
					<input type="checkbox" bind:checked={allow_local_delivery} class="mt-0.5 accent-[var(--ink-primary)]" />
					<span class="text-xs text-[var(--ink-primary)] leading-snug">
						Entrega local (gerenciada pelo dono do produto)
					</span>
				</label>

				<label class="flex items-start gap-2.5 cursor-pointer">
					<input type="checkbox" bind:checked={allow_national_shipping} class="mt-0.5 accent-[var(--ink-primary)]" />
					<span class="text-xs text-[var(--ink-secondary)] leading-snug">
						Envio para outras regiões do Brasil
						<span class="block font-mono-tech text-[10px] text-[var(--ink-muted)]">
							Será ativado quando o envio nacional sair de standby
						</span>
					</span>
				</label>
			</div>
		</div>

		<details class="border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
			<summary class="font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] cursor-pointer select-none">
				Dimensões (standby frete nacional)
			</summary>
			<div class="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3">
				<div class="space-y-1">
					<label for="adm-wg" class="block font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">Peso (g)</label>
					<input id="adm-wg" type="number" min="1" bind:value={weight_g} placeholder="350" class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] px-2.5 py-2 text-xs font-mono-tech text-[var(--ink-primary)]" />
				</div>
				<div class="space-y-1">
					<label for="adm-pw" class="block font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">Largura (cm)</label>
					<input id="adm-pw" type="number" min="1" bind:value={package_width_cm} placeholder="25" class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] px-2.5 py-2 text-xs font-mono-tech text-[var(--ink-primary)]" />
				</div>
				<div class="space-y-1">
					<label for="adm-ph" class="block font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">Altura (cm)</label>
					<input id="adm-ph" type="number" min="1" bind:value={package_height_cm} placeholder="6" class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] px-2.5 py-2 text-xs font-mono-tech text-[var(--ink-primary)]" />
				</div>
				<div class="space-y-1">
					<label for="adm-pl" class="block font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">Comprimento (cm)</label>
					<input id="adm-pl" type="number" min="1" bind:value={package_length_cm} placeholder="32" class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] px-2.5 py-2 text-xs font-mono-tech text-[var(--ink-primary)]" />
				</div>
			</div>
		</details>
	</div>

	<div class="pt-4 border-t border-[var(--border-hairline)] flex items-center justify-end gap-3">
		<button
			type="button"
			onclick={onCancel}
			class="px-4 py-2.5 border border-[var(--border-hairline)] text-xs font-mono-tech text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
		>
			Cancelar
		</button>
		<button
			type="submit"
			disabled={isSubmitting}
			class="px-6 py-2.5 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-xs font-semibold tracking-tight disabled:opacity-50 cursor-pointer"
		>
			{isSubmitting
				? 'Salvando...'
				: editingProduct
					? 'Atualizar Peça'
					: 'Salvar Peça'}
		</button>
	</div>
</form>

<ImageCropperModal
	open={cropSlot !== null}
	imageUrl={cropSourceUrl}
	fileName={cropFileName}
	onCancel={handleCropCancel}
	onApply={handleCropApply}
/>
