<script lang="ts">
	import type { Product } from '../../lib/catalog';
	import {
		CANONICAL_CATEGORIES,
		DEFAULT_WHATSAPP_NUMBER,
		SHIRT_SIZES,
		SHOE_SIZES,
		getDisplayCategory
	} from '../../lib/catalog';

	interface Props {
		editingProduct?: Product | null;
		categories?: string[];
		onCancel: () => void;
		onSaved: (product: Product, isEdit: boolean) => void;
		onError: (msg: string) => void;
	}

	let {
		editingProduct = null,
		categories = [...CANONICAL_CATEGORIES],
		onCancel,
		onSaved,
		onError
	}: Props = $props();

	let title = $state('');
	let price = $state('');
	let category = $state('');
	let catSearch = $state('');
	let description = $state('');
	let size = $state('');
	let color = $state('');
	let width = $state('');
	let length_cm = $state('');
	let quantity = $state(1);
	let origin_zip = $state('69000-000');
	let buy_link = $state(`https://wa.me/${DEFAULT_WHATSAPP_NUMBER}`);

	let previewUrls = $state<[string, string, string]>(['', '', '']);
	let selectedFiles = $state<[File | null, File | null, File | null]>([null, null, null]);
	let removeSlots = $state<[boolean, boolean, boolean]>([false, false, false]);
	let isSubmitting = $state(false);

	$effect(() => {
		if (editingProduct) {
			title = editingProduct.title || '';
			price = editingProduct.price || '';
			category = getDisplayCategory(editingProduct.category);
			description = editingProduct.description || '';
			size = editingProduct.size || '';
			color = editingProduct.color || '';
			width = editingProduct.width || '';
			length_cm = editingProduct.length_cm || '';
			quantity = editingProduct.quantity ?? 1;
			origin_zip = editingProduct.origin_zip || '69000-000';
			buy_link = editingProduct.buy_link || `https://wa.me/${DEFAULT_WHATSAPP_NUMBER}`;
			previewUrls = [
				editingProduct.image_1 || '',
				editingProduct.image_2 || '',
				editingProduct.image_3 || ''
			];
			selectedFiles = [null, null, null];
			removeSlots = [false, false, false];
		} else {
			title = '';
			price = '';
			category = '';
			description = '';
			size = '';
			color = '';
			width = '';
			length_cm = '';
			quantity = 1;
			origin_zip = '69000-000';
			buy_link = `https://wa.me/${DEFAULT_WHATSAPP_NUMBER}`;
			previewUrls = ['', '', ''];
			selectedFiles = [null, null, null];
			removeSlots = [false, false, false];
		}
	});

	let formCategories = $derived.by(() => {
		const base = categories.length > 0 ? categories : ([...CANONICAL_CATEGORIES] as string[]);
		const list = [...base];
		if (category && !list.includes(category)) {
			list.unshift(category);
		}
		const q = catSearch.trim().toLowerCase();
		if (!q) return list;
		return list.filter((c) => c.toLowerCase().includes(q));
	});

	function handleFileChange(e: Event, idx: 0 | 1 | 2) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		selectedFiles[idx] = file;
		selectedFiles = [...selectedFiles] as [File | null, File | null, File | null];
		removeSlots[idx] = false;
		previewUrls[idx] = URL.createObjectURL(file);
		previewUrls = [...previewUrls] as [string, string, string];
	}

	function clearOptionalImage(idx: 1 | 2) {
		selectedFiles[idx] = null;
		selectedFiles = [...selectedFiles] as [File | null, File | null, File | null];
		previewUrls[idx] = '';
		previewUrls = [...previewUrls] as [string, string, string];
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
			const maxW = 1200;
			const maxH = 1500;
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

			let blob = await encode('image/webp', 0.85);
			let outExt = 'webp';
			let outMime = 'image/webp';
			if (!blob || blob.size === 0 || blob.type !== 'image/webp') {
				blob = await encode('image/jpeg', 0.85);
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

		if (!title.trim() || !price.trim() || !category.trim() || !buy_link.trim()) {
			onError('Preencha todos os campos obrigatórios.');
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
			fd.set('category', category.trim());
			fd.set('description', description.trim());
			fd.set('size', size);
			fd.set('color', color.trim());
			fd.set('width', width.trim());
			fd.set('length_cm', length_cm.trim());
			fd.set('quantity', String(quantity));
			fd.set('origin_zip', origin_zip.trim() || '69000-000');
			fd.set('buy_link', buy_link.trim());

			for (const idx of [0, 1, 2] as const) {
				if (selectedFiles[idx]) {
					const converted = await maybeConvertHeic(selectedFiles[idx]);
					if (converted) {
						const optimized = await optimizeImageForUpload(converted);
						fd.set(`image_${idx + 1}`, optimized);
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
	class="bg-[#121212] border border-[#242424] p-5 sm:p-6 space-y-6 mb-6"
>
	<div class="flex items-center justify-between border-b border-[#242424] pb-4">
		<div>
			<p class="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#8A8A84]">
				{editingProduct ? `Editando #${editingProduct.id}` : 'Novo registro'}
			</p>
			<h2 class="text-lg font-semibold text-[#F4F3EE]">
				{editingProduct ? editingProduct.title : 'Cadastrar Peça no Acervo'}
			</h2>
		</div>

		<button
			type="button"
			onclick={onCancel}
			class="font-mono-tech text-xs text-[#8A8A84] hover:text-[#F4F3EE] border border-[#242424] px-3 py-1.5 cursor-pointer"
		>
			Cancelar ×
		</button>
	</div>

	<!-- Images -->
	<div class="space-y-2">
		<p class="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#8A8A84]">
			Fotografias (convertidas para WEBP 800×1000 no servidor)
		</p>
		<div class="grid grid-cols-3 gap-3 max-w-xl">
			{#each [0, 1, 2] as idx}
				{@const slotIdx = idx as 0 | 1 | 2}
				<div class="relative">
					<label class="block cursor-pointer group">
						<div
							class="aspect-[4/5] bg-[#0A0A0A] border border-dashed border-[#363632] group-hover:border-[#F4F3EE] transition-colors overflow-hidden flex items-center justify-center relative"
						>
							{#if previewUrls[slotIdx]}
								<img
									src={previewUrls[slotIdx]}
									alt={`Preview ${slotIdx + 1}`}
									class="w-full h-full object-cover"
								/>
								<span
									class="absolute bottom-2 right-2 bg-[#0A0A0A]/90 border border-[#363632] px-2 py-0.5 font-mono-tech text-[10px] text-[#F4F3EE] opacity-0 group-hover:opacity-100 transition-opacity"
								>
									Trocar
								</span>
							{:else}
								<div class="text-center px-2">
									<span class="block font-mono-tech text-sm text-[#5A5A55] mb-1">+</span>
									<span class="font-mono-tech text-[10px] uppercase tracking-wider text-[#8A8A84]">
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

					{#if slotIdx > 0 && previewUrls[slotIdx] && editingProduct}
						<button
							type="button"
							onclick={() => clearOptionalImage(slotIdx as 1 | 2)}
							class="mt-1 w-full py-1 font-mono-tech text-[10px] text-[#8A8A84] hover:text-[#E03E2D] border border-[#242424] bg-[#0A0A0A] cursor-pointer"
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
			<label for="adm-title" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#8A8A84]">
				Título da peça *
			</label>
			<input
				id="adm-title"
				type="text"
				bind:value={title}
				required
				placeholder="Ex: Camisa Linho Vintage"
				class="w-full bg-[#0A0A0A] border border-[#242424] focus:border-[#F4F3EE] px-3 py-2.5 text-sm text-[#F4F3EE] placeholder-[#5A5A55] focus:outline-none"
			/>
		</div>

		<div class="md:col-span-3 space-y-1.5">
			<label for="adm-price" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#8A8A84]">
				Preço *
			</label>
			<input
				id="adm-price"
				type="text"
				bind:value={price}
				required
				placeholder="45,00"
				class="w-full bg-[#0A0A0A] border border-[#242424] focus:border-[#F4F3EE] px-3 py-2.5 text-sm font-mono-tech text-[#F4F3EE] placeholder-[#5A5A55] focus:outline-none"
			/>
		</div>

		<div class="md:col-span-3 space-y-1.5">
			<label for="adm-qty" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#8A8A84]">
				Quantidade *
			</label>
			<input
				id="adm-qty"
				type="number"
				min="0"
				bind:value={quantity}
				required
				class="w-full bg-[#0A0A0A] border border-[#242424] focus:border-[#F4F3EE] px-3 py-2.5 text-sm font-mono-tech text-[#F4F3EE] focus:outline-none"
			/>
		</div>
	</div>

	<!-- Category + Specs -->
	<div class="grid grid-cols-1 md:grid-cols-12 gap-4">
		<div class="md:col-span-4 space-y-1.5">
			<label for="adm-cat" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#8A8A84]">
				Categoria *
			</label>
			<input
				type="text"
				bind:value={catSearch}
				placeholder="Filtrar categoria..."
				class="w-full bg-[#0A0A0A] border border-[#242424] focus:border-[#F4F3EE] px-3 py-1.5 text-xs text-[#F4F3EE] placeholder-[#5A5A55] focus:outline-none mb-1.5"
			/>
			<select
				id="adm-cat"
				bind:value={category}
				required
				class="w-full bg-[#0A0A0A] border border-[#242424] focus:border-[#F4F3EE] px-3 py-2.5 text-sm text-[#F4F3EE] focus:outline-none"
			>
				<option value="" disabled>Selecione...</option>
				{#each formCategories as cat}
					<option value={cat}>{cat}</option>
				{/each}
			</select>
		</div>

		<div class="md:col-span-2 space-y-1.5">
			<label for="adm-size" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#8A8A84]">
				Tamanho
			</label>
			<select
				id="adm-size"
				bind:value={size}
				class="w-full bg-[#0A0A0A] border border-[#242424] focus:border-[#F4F3EE] px-3 py-2.5 text-sm text-[#F4F3EE] focus:outline-none"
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

		<div class="md:col-span-2 space-y-1.5">
			<label for="adm-color" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#8A8A84]">
				Cor
			</label>
			<input
				id="adm-color"
				type="text"
				bind:value={color}
				placeholder="Preto / Cru"
				class="w-full bg-[#0A0A0A] border border-[#242424] focus:border-[#F4F3EE] px-3 py-2.5 text-sm text-[#F4F3EE] placeholder-[#5A5A55] focus:outline-none"
			/>
		</div>

		<div class="md:col-span-2 space-y-1.5">
			<label for="adm-width" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#8A8A84]">
				Largura
			</label>
			<input
				id="adm-width"
				type="text"
				bind:value={width}
				placeholder="Ex: 52cm"
				class="w-full bg-[#0A0A0A] border border-[#242424] focus:border-[#F4F3EE] px-3 py-2.5 text-sm font-mono-tech text-[#F4F3EE] placeholder-[#5A5A55] focus:outline-none"
			/>
		</div>

		<div class="md:col-span-2 space-y-1.5">
			<label for="adm-len" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#8A8A84]">
				Comprimento
			</label>
			<input
				id="adm-len"
				type="text"
				bind:value={length_cm}
				placeholder="Ex: 70cm"
				class="w-full bg-[#0A0A0A] border border-[#242424] focus:border-[#F4F3EE] px-3 py-2.5 text-sm font-mono-tech text-[#F4F3EE] placeholder-[#5A5A55] focus:outline-none"
			/>
		</div>
	</div>

	<!-- Description & Metadata -->
	<div class="grid grid-cols-1 md:grid-cols-12 gap-4">
		<div class="md:col-span-6 space-y-1.5">
			<label for="adm-desc" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#8A8A84]">
				Descrição / Estado da peça
			</label>
			<textarea
				id="adm-desc"
				rows="3"
				bind:value={description}
				placeholder="Detalhes de tecido, conservação ou medidas..."
				class="w-full bg-[#0A0A0A] border border-[#242424] focus:border-[#F4F3EE] px-3 py-2.5 text-sm text-[#F4F3EE] placeholder-[#5A5A55] focus:outline-none resize-y"
			></textarea>
		</div>

		<div class="md:col-span-3 space-y-1.5">
			<label for="adm-zip" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#8A8A84]">
				CEP de origem
			</label>
			<input
				id="adm-zip"
				type="text"
				bind:value={origin_zip}
				placeholder="69000-000"
				class="w-full bg-[#0A0A0A] border border-[#242424] focus:border-[#F4F3EE] px-3 py-2.5 text-sm font-mono-tech text-[#F4F3EE] placeholder-[#5A5A55] focus:outline-none"
			/>
		</div>

		<div class="md:col-span-3 space-y-1.5">
			<label for="adm-wa" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[#8A8A84]">
				Link WhatsApp *
			</label>
			<input
				id="adm-wa"
				type="text"
				bind:value={buy_link}
				required
				class="w-full bg-[#0A0A0A] border border-[#242424] focus:border-[#F4F3EE] px-3 py-2.5 text-sm font-mono-tech text-[#F4F3EE] focus:outline-none"
			/>
		</div>
	</div>

	<div class="pt-4 border-t border-[#242424] flex items-center justify-end gap-3">
		<button
			type="button"
			onclick={onCancel}
			class="px-4 py-2.5 border border-[#242424] text-xs font-mono-tech text-[#8A8A84] hover:text-[#F4F3EE] cursor-pointer"
		>
			Cancelar
		</button>
		<button
			type="submit"
			disabled={isSubmitting}
			class="px-6 py-2.5 bg-[#F4F3EE] text-[#060606] hover:bg-white text-xs font-semibold tracking-tight disabled:opacity-50 cursor-pointer"
		>
			{isSubmitting
				? 'Salvando...'
				: editingProduct
					? 'Atualizar Peça'
					: 'Salvar Peça'}
		</button>
	</div>
</form>
