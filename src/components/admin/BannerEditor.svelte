<script lang="ts">
	import { BRAND_CHANNELS } from '../../lib/catalog';
	import type { HomeBannerConfig, HomeBannerTone } from '../../lib/siteConfig';
	import HomeBanner from '../editorial/HomeBanner.svelte';

	interface Props {
		banner: HomeBannerConfig;
		onSaved: (banner: HomeBannerConfig) => void;
		onNotify: (msg: string, type?: 'success' | 'error') => void;
	}

	let { banner, onSaved, onNotify }: Props = $props();

	let enabled = $state(true);
	let eyebrow = $state('');
	let title = $state('');
	let subtitle = $state('');
	let ctaLabel = $state('');
	let ctaHref = $state('');
	let secondaryCtaLabel = $state('');
	let secondaryCtaHref = $state('');
	let accentTone = $state<HomeBannerTone>('burgundy');

	let mediaFile = $state<File | null>(null);
	let posterFile = $state<File | null>(null);
	let secondaryImageFile = $state<File | null>(null);
	let removeSecondaryImage = $state(false);
	let useDefaultMedia = $state(false);

	let mediaPreviewUrl = $state('');
	let mediaPreviewType = $state<'video' | 'image'>('video');
	let posterPreviewUrl = $state('');
	let secondaryPreviewUrl = $state('');

	let isSaving = $state(false);
	let isResetting = $state(false);

	$effect(() => {
		enabled = banner.enabled;
		eyebrow = banner.eyebrow;
		title = banner.title;
		subtitle = banner.subtitle;
		ctaLabel = banner.ctaLabel;
		ctaHref = banner.ctaHref;
		secondaryCtaLabel = banner.secondaryCtaLabel;
		secondaryCtaHref = banner.secondaryCtaHref;
		accentTone = banner.accentTone;

		mediaFile = null;
		posterFile = null;
		secondaryImageFile = null;
		removeSecondaryImage = false;
		useDefaultMedia = false;

		mediaPreviewUrl = banner.mediaUrl;
		mediaPreviewType = banner.mediaType;
		posterPreviewUrl = banner.posterUrl;
		secondaryPreviewUrl = banner.secondaryImageUrl;
	});

	let livePreviewConfig = $derived<HomeBannerConfig>({
		enabled,
		eyebrow: eyebrow.trim(),
		title: title.trim() || banner.title,
		subtitle: subtitle.trim(),
		ctaLabel: ctaLabel.trim() || 'Explorar Acervo',
		ctaHref: ctaHref.trim() || '#acervo',
		secondaryCtaLabel: secondaryCtaLabel.trim(),
		secondaryCtaHref: secondaryCtaHref.trim(),
		mediaType: mediaPreviewType,
		mediaUrl: mediaPreviewUrl,
		posterUrl: posterPreviewUrl,
		secondaryImageUrl: removeSecondaryImage ? '' : secondaryPreviewUrl,
		accentTone
	});

	function handleMediaSelect(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		mediaFile = file;
		useDefaultMedia = false;
		mediaPreviewUrl = URL.createObjectURL(file);
		mediaPreviewType =
			file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name) ? 'video' : 'image';
	}

	function handlePosterSelect(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		posterFile = file;
		useDefaultMedia = false;
		posterPreviewUrl = URL.createObjectURL(file);
	}

	function handleSecondarySelect(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		secondaryImageFile = file;
		removeSecondaryImage = false;
		useDefaultMedia = false;
		secondaryPreviewUrl = URL.createObjectURL(file);
	}

	function applyQuickSecondary(label: string, href: string) {
		secondaryCtaLabel = label;
		secondaryCtaHref = href;
	}

	async function optimizeBannerImage(file: File): Promise<File> {
		if (file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name)) {
			return file;
		}
		try {
			const maxW = 1600;
			const maxH = 1600;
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

			let blob = await encode('image/webp', 0.84);
			let outExt = 'webp';
			let outMime = 'image/webp';
			if (!blob || blob.size === 0 || blob.type !== 'image/webp') {
				blob = await encode('image/jpeg', 0.85);
				outExt = 'jpg';
				outMime = 'image/jpeg';
			}

			canvas.width = 0;
			canvas.height = 0;

			if (!blob || blob.size === 0) return file;
			if (blob.size >= file.size && scale === 1) return file;

			const baseName = file.name.replace(/\.[^.]+$/, '') || 'banner';
			return new File([blob], `${baseName}.${outExt}`, { type: outMime });
		} catch {
			return file;
		}
	}

	async function safeJson<T>(res: Response): Promise<T | null> {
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
		if (isSaving || isResetting) return;
		isSaving = true;
		try {
			const fd = new FormData();
			fd.set('enabled', enabled ? 'true' : 'false');
			fd.set('eyebrow', eyebrow);
			fd.set('title', title);
			fd.set('subtitle', subtitle);
			fd.set('ctaLabel', ctaLabel);
			fd.set('ctaHref', ctaHref);
			fd.set('secondaryCtaLabel', secondaryCtaLabel);
			fd.set('secondaryCtaHref', secondaryCtaHref);
			fd.set('accentTone', accentTone);
			if (removeSecondaryImage) fd.set('removeSecondaryImage', 'true');
			if (useDefaultMedia) fd.set('useDefaultMedia', 'true');
			if (mediaFile) fd.set('mediaFile', await optimizeBannerImage(mediaFile));
			if (posterFile) fd.set('posterFile', await optimizeBannerImage(posterFile));
			if (secondaryImageFile) {
				fd.set('secondaryImageFile', await optimizeBannerImage(secondaryImageFile));
			}

			const res = await fetch('/api/admin/banner', {
				method: 'POST',
				body: fd
			});
			const json = await safeJson<{ banner?: HomeBannerConfig; error?: string }>(res);
			if (!res.ok || !json?.banner) {
				onNotify(json?.error || 'Erro ao salvar banner.', 'error');
				return;
			}
			onSaved(json.banner);
			onNotify('Banner da Home atualizado.');
		} catch {
			onNotify('Erro de conexão ao salvar banner.', 'error');
		} finally {
			isSaving = false;
		}
	}

	async function handleResetCampaign() {
		if (isResetting || isSaving) return;
		isResetting = true;
		try {
			const res = await fetch('/api/admin/banner', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ action: 'reset' })
			});
			const json = await safeJson<{ banner?: HomeBannerConfig; error?: string }>(res);
			if (!res.ok || !json?.banner) {
				onNotify(json?.error || 'Erro ao restaurar campanha padrão.', 'error');
				return;
			}
			onSaved(json.banner);
			onNotify('Campanha "1 Ano de A Garagem" restaurada.');
		} catch {
			onNotify('Erro de conexão ao restaurar campanha.', 'error');
		} finally {
			isResetting = false;
		}
	}
</script>

<div class="space-y-8">
	<form onsubmit={handleSubmit} class="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-6">
		<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
			<div>
				<p class="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[var(--ink-secondary)]">
					Destaque da Home (clique na logo)
				</p>
				<h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)] mt-0.5">
					Editar banner editorial de campanha
				</h2>
			</div>

			<div class="flex flex-wrap items-center gap-3">
				<label class="inline-flex items-center gap-2.5 border border-[var(--border-hairline)] bg-[var(--bg-sheet)] px-3 py-2 cursor-pointer">
					<input type="checkbox" bind:checked={enabled} class="accent-[var(--ink-primary)]" />
					<span class="font-mono-tech text-xs text-[var(--ink-primary)]">
						{enabled ? 'Banner ativo na Home' : 'Banner oculto'}
					</span>
				</label>

				<button
					type="button"
					disabled={isResetting || isSaving}
					onclick={handleResetCampaign}
					class="px-3.5 py-2 border border-[var(--border-strong)] hover:border-[var(--ink-primary)] font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer disabled:opacity-50"
				>
					{isResetting ? 'Restaurando...' : 'Restaurar Campanha 1 Ano'}
				</button>
			</div>
		</div>

		<div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
			<!-- Copy & CTAs -->
			<div class="lg:col-span-7 space-y-4">
				<div class="grid grid-cols-1 sm:grid-cols-12 gap-4">
					<div class="sm:col-span-8">
						<label
							for="banner-eyebrow"
							class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] mb-1.5"
						>
							Etiqueta / Selo Superior
						</label>
						<input
							id="banner-eyebrow"
							type="text"
							bind:value={eyebrow}
							placeholder="Ex.: Destaque · 1 Ano de A Garagem"
							class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none"
						/>
					</div>

					<div class="sm:col-span-4">
						<label
							for="banner-tone"
							class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] mb-1.5"
						>
							Tom Atmosférico
						</label>
						<select
							id="banner-tone"
							bind:value={accentTone}
							class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none"
						>
							<option value="burgundy">Bordô (1 Ano)</option>
							<option value="olive">Verde Oliva</option>
							<option value="obsidian">Obsidian Neutro</option>
						</select>
					</div>
				</div>

				<div>
					<label
						for="banner-title"
						class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] mb-1.5"
					>
						Título Principal
					</label>
					<input
						id="banner-title"
						type="text"
						bind:value={title}
						required
						placeholder="Ex.: Um ano de bazar — e o presente é de vocês."
						class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none"
					/>
				</div>

				<div>
					<label
						for="banner-subtitle"
						class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] mb-1.5"
					>
						Texto de Apoio
					</label>
					<textarea
						id="banner-subtitle"
						rows="3"
						bind:value={subtitle}
						placeholder="Descrição curta da campanha ou coleção em destaque..."
						class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none"
					></textarea>
				</div>

				<div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-hairline)]">
					<div>
						<label
							for="banner-cta-label"
							class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] mb-1.5"
						>
							Botão Principal (Texto)
						</label>
						<input
							id="banner-cta-label"
							type="text"
							bind:value={ctaLabel}
							required
							class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:outline-none"
						/>
					</div>
					<div>
						<label
							for="banner-cta-href"
							class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] mb-1.5"
						>
							Botão Principal (Link)
						</label>
						<input
							id="banner-cta-href"
							type="text"
							bind:value={ctaHref}
							required
							placeholder="#acervo ou URL completa"
							class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2 text-sm font-mono-tech text-[var(--ink-primary)] focus:outline-none"
						/>
					</div>
				</div>

				<div class="space-y-3 pt-2 border-t border-[var(--border-hairline)]">
					<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div>
							<label
								for="banner-sec-label"
								class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] mb-1.5"
							>
								Botão Secundário (Opcional)
							</label>
							<input
								id="banner-sec-label"
								type="text"
								bind:value={secondaryCtaLabel}
								placeholder="Ex.: Grupo Valores Especiais"
								class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:outline-none"
							/>
						</div>
						<div>
							<label
								for="banner-sec-href"
								class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] mb-1.5"
							>
								Botão Secundário (Link)
							</label>
							<input
								id="banner-sec-href"
								type="text"
								bind:value={secondaryCtaHref}
								placeholder="https://..."
								class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2 text-sm font-mono-tech text-[var(--ink-primary)] focus:outline-none"
							/>
						</div>
					</div>

					<div class="flex flex-wrap items-center gap-1.5">
						<span class="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-muted)] mr-1">
							Atalhos oficiais:
						</span>
						<button
							type="button"
							onclick={() => applyQuickSecondary('Grupo Valores Especiais', BRAND_CHANNELS.whatsappGroup)}
							class="px-2 py-1 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] font-mono-tech text-[10px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
						>
							Grupo
						</button>
						<button
							type="button"
							onclick={() => applyQuickSecondary('Canal de Novidades', BRAND_CHANNELS.whatsappChannel)}
							class="px-2 py-1 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] font-mono-tech text-[10px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
						>
							Canal
						</button>
						<button
							type="button"
							onclick={() => applyQuickSecondary('Atendimento WhatsApp', BRAND_CHANNELS.whatsappSupport)}
							class="px-2 py-1 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] font-mono-tech text-[10px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
						>
							Atendimento
						</button>
						<button
							type="button"
							onclick={() => applyQuickSecondary('Ver Localização', BRAND_CHANNELS.mapsLocation)}
							class="px-2 py-1 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] font-mono-tech text-[10px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
						>
							Maps
						</button>
					</div>
				</div>
			</div>

			<!-- Media Uploads -->
			<div class="lg:col-span-5 space-y-4 border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)] pt-4 lg:pt-0 lg:pl-6">
				<div>
					<label
						for="banner-media-file"
						class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] mb-1.5"
					>
						Mídia Principal (Foto ou Vídeo MP4/WebM)
					</label>
					<input
						id="banner-media-file"
						type="file"
						accept="image/*,video/mp4,video/webm"
						onchange={handleMediaSelect}
						class="w-full text-xs font-mono-tech text-[var(--ink-secondary)] file:mr-3 file:py-2 file:px-3 file:border file:border-[var(--border-strong)] file:bg-[var(--bg-sheet)] file:text-[var(--ink-primary)] file:cursor-pointer"
					/>
					<p class="font-mono-tech text-[10px] text-[var(--ink-muted)] mt-1 truncate">
						Atual: {mediaFile ? mediaFile.name : banner.mediaUrl}
					</p>
				</div>

				{#if mediaPreviewType === 'video'}
					<div>
						<label
							for="banner-poster-file"
							class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] mb-1.5"
						>
							Capa do Vídeo / Poster (Opcional)
						</label>
						<input
							id="banner-poster-file"
							type="file"
							accept="image/*"
							onchange={handlePosterSelect}
							class="w-full text-xs font-mono-tech text-[var(--ink-secondary)] file:mr-3 file:py-2 file:px-3 file:border file:border-[var(--border-strong)] file:bg-[var(--bg-sheet)] file:text-[var(--ink-primary)] file:cursor-pointer"
						/>
					</div>
				{/if}

				<div class="pt-2 border-t border-[var(--border-hairline)]">
					<label
						for="banner-sec-file"
						class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] mb-1.5"
					>
						Foto Editorial de Apoio (Díptico Desktop)
					</label>
					<input
						id="banner-sec-file"
						type="file"
						accept="image/*"
						onchange={handleSecondarySelect}
						class="w-full text-xs font-mono-tech text-[var(--ink-secondary)] file:mr-3 file:py-2 file:px-3 file:border file:border-[var(--border-strong)] file:bg-[var(--bg-sheet)] file:text-[var(--ink-primary)] file:cursor-pointer"
					/>
					{#if secondaryPreviewUrl}
						<label class="inline-flex items-center gap-2 mt-2 cursor-pointer">
							<input type="checkbox" bind:checked={removeSecondaryImage} class="accent-[#E03E2D]" />
							<span class="font-mono-tech text-[11px] text-[var(--ink-secondary)]">
								Remover imagem secundária (usar quadro único)
							</span>
						</label>
					{/if}
				</div>

				<div class="pt-4 border-t border-[var(--border-hairline)] flex flex-wrap justify-end gap-3">
					<button
						type="submit"
						disabled={isSaving || isResetting}
						class="w-full sm:w-auto px-6 py-3 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-xs font-semibold tracking-tight disabled:opacity-50 cursor-pointer"
					>
						{isSaving ? 'Salvando Banner...' : 'Salvar Alterações no Banner'}
					</button>
				</div>
			</div>
		</div>
	</form>

	<!-- Live Editorial Preview -->
	<div class="border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
		<div class="px-4 py-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center justify-between font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
			<span>Pré-visualização na Home</span>
			<span>{enabled ? 'Visível quando o visitante está em Todos / Home' : 'Oculto na vitrine'}</span>
		</div>
		<div class={enabled ? '' : 'opacity-40 grayscale'}>
			<HomeBanner banner={livePreviewConfig} preview={true} />
		</div>
	</div>
</div>
