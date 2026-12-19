<script lang="ts">
	import { lockPageScroll, unlockPageScroll } from '../../lib/scrollLock';

	type AspectPreset = '3:4' | '4:5' | '1:1';

	const ASPECT_CONFIG: Record<AspectPreset, { label: string; ratio: number; outW: number; outH: number }> = {
		'3:4': { label: '3:4', ratio: 3 / 4, outW: 900, outH: 1200 },
		'4:5': { label: '4:5', ratio: 4 / 5, outW: 960, outH: 1200 },
		'1:1': { label: '1:1', ratio: 1, outW: 1000, outH: 1000 }
	};

	const MIN_ZOOM = 1;
	const MAX_ZOOM = 3.5;

	interface Props {
		open: boolean;
		imageUrl: string;
		fileName?: string;
		onCancel: () => void;
		onApply: (file: File, previewUrl: string) => void;
	}

	let {
		open = false,
		imageUrl = '',
		fileName = 'imagem.webp',
		onCancel,
		onApply
	}: Props = $props();

	let aspect = $state<AspectPreset>('3:4');
	let zoom = $state(1);
	let rotation = $state(0);
	let tx = $state(0);
	let ty = $state(0);

	let frameEl = $state<HTMLDivElement | null>(null);
	let imgEl = $state<HTMLImageElement | null>(null);
	let frameW = $state(0);
	let frameH = $state(0);
	let natW = $state(0);
	let natH = $state(0);

	let safeSrc = $state('');
	let loadingSrc = $state(false);
	let loadError = $state('');
	let exporting = $state(false);
	let ownedBlobUrl = '';

	// Pointer gesture tracking (drag + pinch-to-zoom)
	const activePointers = new Map<number, { x: number; y: number }>();
	let lastPanX = 0;
	let lastPanY = 0;
	let lastPinchDist = 0;
	let lastPinchZoom = 1;

	let activeConfig = $derived(ASPECT_CONFIG[aspect]);

	let effDims = $derived.by(() => {
		const isSwapped = rotation % 180 !== 0;
		return {
			effW: isSwapped ? natH : natW,
			effH: isSwapped ? natW : natH
		};
	});

	let baseScale = $derived.by(() => {
		if (!frameW || !frameH || !effDims.effW || !effDims.effH) return 1;
		return Math.max(frameW / effDims.effW, frameH / effDims.effH);
	});

	let totalScale = $derived(baseScale * zoom);

	function clampOffsets(nextTx: number, nextTy: number, targetZoom = zoom): { x: number; y: number } {
		if (!frameW || !frameH || !effDims.effW || !effDims.effH) {
			return { x: 0, y: 0 };
		}
		const s = baseScale * targetZoom;
		const maxTx = Math.max(0, (effDims.effW * s - frameW) / 2);
		const maxTy = Math.max(0, (effDims.effH * s - frameH) / 2);
		return {
			x: Math.max(-maxTx, Math.min(maxTx, nextTx)),
			y: Math.max(-maxTy, Math.min(maxTy, nextTy))
		};
	}

	function setZoomClamped(nextZoom: number) {
		const clampedZ = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
		zoom = Number(clampedZ.toFixed(3));
		const nextOffset = clampOffsets(tx, ty, zoom);
		tx = nextOffset.x;
		ty = nextOffset.y;
	}

	function resetTransform() {
		zoom = 1;
		rotation = 0;
		tx = 0;
		ty = 0;
	}

	function rotate90() {
		rotation = (rotation + 90) % 360;
		tx = 0;
		ty = 0;
	}

	function selectAspect(next: AspectPreset) {
		aspect = next;
		requestAnimationFrame(() => {
			const nextOffset = clampOffsets(tx, ty, zoom);
			tx = nextOffset.x;
			ty = nextOffset.y;
		});
	}

	function cleanupOwnedBlob() {
		if (ownedBlobUrl) {
			URL.revokeObjectURL(ownedBlobUrl);
			ownedBlobUrl = '';
		}
	}

	// Lock scroll + Escape key while modal is open
	$effect(() => {
		if (!open) return;
		lockPageScroll();
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape' && !exporting) {
				e.preventDefault();
				onCancel();
			}
		};
		window.addEventListener('keydown', onKeyDown);
		return () => {
			unlockPageScroll();
			window.removeEventListener('keydown', onKeyDown);
		};
	});

	// Load image via CORS fetch when remote URL to avoid tainted canvas
	$effect(() => {
		if (!open || !imageUrl) {
			cleanupOwnedBlob();
			safeSrc = '';
			loadError = '';
			loadingSrc = false;
			return;
		}

		let cancelled = false;
		resetTransform();
		natW = 0;
		natH = 0;
		loadError = '';
		cleanupOwnedBlob();

		if (/^https?:\/\//i.test(imageUrl)) {
			loadingSrc = true;
			safeSrc = '';
			fetch(imageUrl, { mode: 'cors', cache: 'no-cache' })
				.then(async (res) => {
					if (!res.ok) throw new Error(`HTTP ${res.status}`);
					return res.blob();
				})
				.then((blob) => {
					if (cancelled) return;
					const objUrl = URL.createObjectURL(blob);
					ownedBlobUrl = objUrl;
					safeSrc = objUrl;
				})
				.catch(() => {
					if (cancelled) return;
					loadError = 'Não foi possível carregar a foto para recorte. Tente reenviar o arquivo.';
				})
				.finally(() => {
					if (!cancelled) loadingSrc = false;
				});
		} else {
			loadingSrc = false;
			safeSrc = imageUrl;
		}

		return () => {
			cancelled = true;
			cleanupOwnedBlob();
		};
	});

	// Observe crop frame dimensions
	$effect(() => {
		if (!open || !frameEl) return;
		const updateSize = () => {
			if (!frameEl) return;
			const rect = frameEl.getBoundingClientRect();
			frameW = rect.width;
			frameH = rect.height;
			const nextOffset = clampOffsets(tx, ty, zoom);
			tx = nextOffset.x;
			ty = nextOffset.y;
		};
		updateSize();
		const ro = new ResizeObserver(updateSize);
		ro.observe(frameEl);
		return () => ro.disconnect();
	});

	function handleImageLoad(e: Event) {
		const el = e.currentTarget as HTMLImageElement;
		natW = el.naturalWidth || 0;
		natH = el.naturalHeight || 0;
		tx = 0;
		ty = 0;
		zoom = 1;
	}

	function handlePointerDown(e: PointerEvent) {
		if (!frameEl || loadingSrc || Boolean(loadError) || exporting) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

		if (activePointers.size === 1) {
			lastPanX = e.clientX;
			lastPanY = e.clientY;
		} else if (activePointers.size === 2) {
			const [a, b] = Array.from(activePointers.values());
			lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
			lastPinchZoom = zoom;
		}
	}

	function handlePointerMove(e: PointerEvent) {
		if (!activePointers.has(e.pointerId)) return;
		activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

		if (activePointers.size === 1) {
			const dx = e.clientX - lastPanX;
			const dy = e.clientY - lastPanY;
			lastPanX = e.clientX;
			lastPanY = e.clientY;
			const clamped = clampOffsets(tx + dx, ty + dy, zoom);
			tx = clamped.x;
			ty = clamped.y;
		} else if (activePointers.size === 2) {
			const [a, b] = Array.from(activePointers.values());
			const dist = Math.hypot(b.x - a.x, b.y - a.y);
			if (lastPinchDist > 0) {
				setZoomClamped(lastPinchZoom * (dist / lastPinchDist));
			}
		}
	}

	function handlePointerEnd(e: PointerEvent) {
		activePointers.delete(e.pointerId);
		if (activePointers.size === 1) {
			const remaining = Array.from(activePointers.values())[0];
			lastPanX = remaining.x;
			lastPanY = remaining.y;
		}
		if (activePointers.size < 2) {
			lastPinchDist = 0;
		}
	}

	function handleWheel(e: WheelEvent) {
		if (loadingSrc || Boolean(loadError) || exporting) return;
		e.preventDefault();
		const delta = -e.deltaY * 0.002;
		setZoomClamped(zoom + delta);
	}

	async function handleApply() {
		if (!imgEl || !frameW || !frameH || !natW || !natH || exporting) return;
		exporting = true;
		loadError = '';

		try {
			const { outW, outH } = activeConfig;
			const ratio = outW / frameW;
			const canvas = document.createElement('canvas');
			canvas.width = outW;
			canvas.height = outH;
			const ctx = canvas.getContext('2d');
			if (!ctx) throw new Error('Canvas 2D indisponível');

			ctx.fillStyle = '#FFFFFF';
			ctx.fillRect(0, 0, outW, outH);
			ctx.translate(outW / 2 + tx * ratio, outH / 2 + ty * ratio);
			ctx.rotate((rotation * Math.PI) / 180);
			ctx.scale(totalScale * ratio, totalScale * ratio);
			ctx.drawImage(imgEl, -natW / 2, -natH / 2, natW, natH);

			const encode = (mime: string, quality: number) =>
				new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

			let blob = await encode('image/webp', 0.86);
			let outExt = 'webp';
			let outMime = 'image/webp';
			if (!blob || blob.size === 0 || blob.type !== 'image/webp') {
				blob = await encode('image/jpeg', 0.88);
				outExt = 'jpg';
				outMime = 'image/jpeg';
			}

			canvas.width = 0;
			canvas.height = 0;

			if (!blob || blob.size === 0) {
				throw new Error('Falha ao exportar recorte');
			}

			const baseName = fileName.replace(/\.[^.]+$/, '') || 'imagem';
			const croppedFile = new File([blob], `${baseName}-recorte.${outExt}`, { type: outMime });
			const previewUrl = URL.createObjectURL(blob);
			onApply(croppedFile, previewUrl);
		} catch (err) {
			console.error('Image crop error:', err);
			loadError = 'Erro ao recortar a imagem. Tente novamente ou use outra foto.';
		} finally {
			exporting = false;
		}
	}
</script>

{#if open}
	<div
		class="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6"
		role="dialog"
		aria-modal="true"
		aria-label="Recortar e ajustar zoom da fotografia"
	>
		<!-- Backdrop -->
		<button
			type="button"
			aria-label="Fechar editor de recorte"
			onclick={() => !exporting && onCancel()}
			class="fixed inset-0 bg-[var(--backdrop-bg)]/80 cursor-pointer"
		></button>

		<!-- Modal Panel -->
		<div
			class="relative z-10 w-full max-w-xl bg-[var(--bg-sheet)] border border-[var(--border-strong)] flex flex-col max-h-[92vh] overflow-hidden"
		>
			<!-- Header -->
			<div class="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border-hairline)] shrink-0">
				<div>
					<p class="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[var(--ink-secondary)]">
						Editor de imagem
					</p>
					<h3 class="text-sm sm:text-base font-semibold text-[var(--ink-primary)]">
						Zoom e Recorte
					</h3>
				</div>

				<button
					type="button"
					disabled={exporting}
					onclick={onCancel}
					aria-label="Cancelar recorte"
					class="w-8 h-8 flex items-center justify-center border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] font-mono-tech text-sm cursor-pointer disabled:opacity-50"
				>
					×
				</button>
			</div>

			<!-- Scrollable Body -->
			<div class="overflow-y-auto p-4 space-y-4 flex-1">
				<!-- Crop Frame Stage -->
				<div class="flex justify-center bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-3 sm:p-4">
					<div
						bind:this={frameEl}
						onpointerdown={handlePointerDown}
						onpointermove={handlePointerMove}
						onpointerup={handlePointerEnd}
						onpointercancel={handlePointerEnd}
						onwheel={handleWheel}
						style={`aspect-ratio: ${activeConfig.ratio};`}
						class="relative w-full max-w-[290px] sm:max-w-[330px] max-h-[48vh] bg-[var(--bg-canvas)] border border-[var(--ink-primary)] overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing"
					>
						{#if loadingSrc}
							<div class="absolute inset-0 flex items-center justify-center font-mono-tech text-xs text-[var(--ink-secondary)]">
								Carregando foto...
							</div>
						{:else if loadError && !safeSrc}
							<div class="absolute inset-0 flex items-center justify-center p-4 text-center font-mono-tech text-xs" style="color: var(--status-error-text);">
								{loadError}
							</div>
						{:else if safeSrc}
							<img
								bind:this={imgEl}
								src={safeSrc}
								alt="Área de recorte"
								draggable="false"
								onload={handleImageLoad}
								class="absolute left-1/2 top-1/2 max-w-none pointer-events-none select-none will-change-transform"
								style={`width: ${natW}px; height: ${natH}px; transform: translate(-50%, -50%) translate3d(${tx}px, ${ty}px, 0) rotate(${rotation}deg) scale(${totalScale});`}
							/>
						{/if}

						<!-- Subtle Rule of Thirds Grid -->
						<div class="pointer-events-none absolute inset-0" aria-hidden="true">
							<div class="absolute inset-y-0 left-1/3 w-px bg-[var(--ink-primary)]/25"></div>
							<div class="absolute inset-y-0 left-2/3 w-px bg-[var(--ink-primary)]/25"></div>
							<div class="absolute inset-x-0 top-1/3 h-px bg-[var(--ink-primary)]/25"></div>
							<div class="absolute inset-x-0 top-2/3 h-px bg-[var(--ink-primary)]/25"></div>
						</div>
					</div>
				</div>

				<p class="font-mono-tech text-[10px] text-center text-[var(--ink-muted)]">
					Arraste para enquadrar · Use dois dedos ou a roda do mouse para dar zoom
				</p>

				{#if loadError && safeSrc}
					<div
						class="p-2.5 border font-mono-tech text-xs"
						style="background: var(--status-error-bg); border-color: var(--status-error-border); color: var(--status-error-text);"
					>
						{loadError}
					</div>
				{/if}

				<!-- Zoom Controls -->
				<div class="space-y-1.5">
					<div class="flex items-center justify-between font-mono-tech text-[11px]">
						<span class="uppercase tracking-[0.1em] text-[var(--ink-secondary)]">Zoom</span>
						<span class="text-[var(--ink-primary)] tabular-nums">{zoom.toFixed(1)}x</span>
					</div>
					<div class="flex items-center gap-2">
						<button
							type="button"
							aria-label="Diminuir zoom"
							onclick={() => setZoomClamped(zoom - 0.15)}
							class="w-8 h-8 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] font-mono-tech text-sm text-[var(--ink-primary)] cursor-pointer shrink-0"
						>
							−
						</button>
						<input
							type="range"
							aria-label="Controle de zoom"
							min={MIN_ZOOM}
							max={MAX_ZOOM}
							step="0.02"
							value={zoom}
							oninput={(e) => setZoomClamped(Number((e.currentTarget as HTMLInputElement).value))}
							class="flex-1 accent-[var(--ink-primary)] cursor-pointer"
						/>
						<button
							type="button"
							aria-label="Aumentar zoom"
							onclick={() => setZoomClamped(zoom + 0.15)}
							class="w-8 h-8 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] font-mono-tech text-sm text-[var(--ink-primary)] cursor-pointer shrink-0"
						>
							+
						</button>
					</div>
				</div>

				<!-- Aspect Ratio & Transform Controls -->
				<div class="flex flex-wrap items-center justify-between gap-2 pt-1">
					<div class="inline-flex border border-[var(--border-hairline)]" role="group" aria-label="Proporção do recorte">
						{#each (['3:4', '4:5', '1:1'] as AspectPreset[]) as preset, i}
							<button
								type="button"
								aria-pressed={aspect === preset}
								onclick={() => selectAspect(preset)}
								class="px-3 py-1.5 font-mono-tech text-[11px] transition-colors cursor-pointer {i > 0
									? 'border-l border-[var(--border-hairline)]'
									: ''} {aspect === preset
									? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-medium'
									: 'bg-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'}"
							>
								{ASPECT_CONFIG[preset].label}
							</button>
						{/each}
					</div>

					<div class="flex items-center gap-2">
						<button
							type="button"
							onclick={rotate90}
							class="px-2.5 py-1.5 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] font-mono-tech text-[11px] text-[var(--ink-primary)] cursor-pointer"
						>
							Girar 90°
						</button>
						<button
							type="button"
							onclick={resetTransform}
							class="px-2.5 py-1.5 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] font-mono-tech text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
						>
							Resetar
						</button>
					</div>
				</div>
			</div>

			<!-- Footer Actions -->
			<div class="flex items-center justify-end gap-2 px-4 py-3 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] shrink-0">
				<button
					type="button"
					disabled={exporting}
					onclick={onCancel}
					class="px-4 py-2 border border-[var(--border-strong)] font-mono-tech text-xs text-[var(--ink-primary)] hover:border-[var(--ink-primary)] cursor-pointer disabled:opacity-50"
				>
					Cancelar
				</button>
				<button
					type="button"
					disabled={exporting || loadingSrc || !safeSrc || !natW}
					onclick={handleApply}
					class="px-4 py-2 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] font-mono-tech text-xs font-semibold cursor-pointer disabled:opacity-50"
				>
					{exporting ? 'Aplicando...' : 'Aplicar recorte'}
				</button>
			</div>
		</div>
	</div>
{/if}
