<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import type { GarimpoItem, Product } from '../../lib/catalog';
	import {
		buildSingleProductWhatsAppUrl,
		formatIndex,
		formatPrice,
		getDisplayCategory,
		getOriginLabel,
		getProductImages,
		isProductAvailable
	} from '../../lib/catalog';
	import { buildProductAlt, inferItemConditionLabel } from '../../lib/seo';
	import {
		DEFAULT_STORE_SETTINGS,
		formatCents,
		formatCountdown,
		isProductReserved,
		type PublicStoreSettings
	} from '../../lib/checkout';
	import { addToGarimpo, garimpoItems, isInGarimpoList } from '../../stores/garimpo';
	import { openDrawer } from '../../stores/ui';
	import { lockPageScroll, unlockPageScroll } from '../../lib/scrollLock';
	import ProductGallery from '../product/ProductGallery.svelte';

	interface Props {
		product: Product | null;
		indexNumber?: number;
		hasPrev?: boolean;
		hasNext?: boolean;
		storeSettings?: PublicStoreSettings;
		onClose: () => void;
		onNavigate: (delta: -1 | 1) => void;
	}

	let {
		product = null,
		indexNumber = 1,
		hasPrev = false,
		hasNext = false,
		storeSettings = DEFAULT_STORE_SETTINGS,
		onClose,
		onNavigate
	}: Props = $props();

	let nowMs = $state(Date.now());

	let sheetEl: HTMLElement | null = $state(null);
	let scrollEl: HTMLElement | null = $state(null);
	let offsetY = $state(0);
	let isDragging = $state(false);
	let isClosing = $state(false);
	let isOpening = $state(true);
	let handleActive = $state(false);
	let copied = $state(false);
	let lightboxOpen = $state(false);
	let listItems = $state<readonly GarimpoItem[]>([]);

	let activePointerId: number | null = null;
	let dragOrigin: 'handle' | 'content' | null = null;
	let startY = 0;
	let lastY = 0;
	let lastTime = 0;
	let velocityY = 0;
	let contentDragArmed = false;
	let previousProductId: number | null = null;
	let hasScrollLock = false;

	function portal(node: HTMLElement) {
		document.body.appendChild(node);
		return {
			destroy() {
				node.remove();
			}
		};
	}

	function reducedMotion(): boolean {
		return (
			typeof window !== 'undefined' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches
		);
	}

	function acquireScrollLock() {
		if (hasScrollLock) return;
		hasScrollLock = true;
		lockPageScroll();
	}

	function releaseScrollLock() {
		if (!hasScrollLock) return;
		hasScrollLock = false;
		unlockPageScroll();
	}

	function setBackgroundScale(progress: number, dragging = false) {
		if (typeof document === 'undefined' || reducedMotion()) return;
		const shell = document.getElementById('page-shell');
		if (!shell) return;
		const clamped = Math.max(0, Math.min(1, progress));
		const scale = 0.985 + clamped * 0.015;
		shell.style.transformOrigin = 'top center';
		shell.style.transition = dragging ? 'none' : 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)';
		shell.style.transform = clamped >= 0.999 ? '' : `scale(${scale.toFixed(4)})`;
	}

	function resetBackgroundScale() {
		if (typeof document === 'undefined') return;
		const shell = document.getElementById('page-shell');
		if (!shell) return;
		shell.style.transformOrigin = '';
		shell.style.transition = '';
		shell.style.transform = '';
	}

	onMount(() => {
		const unsub = garimpoItems.subscribe((v) => {
			listItems = v;
		});
		return () => {
			unsub();
			releaseScrollLock();
			resetBackgroundScale();
		};
	});

	onDestroy(() => {
		releaseScrollLock();
		resetBackgroundScale();
	});

	$effect(() => {
		const el = scrollEl;
		if (!el) return;

		let touchStartX = 0;
		let touchStartY = 0;
		let touchLastY = 0;
		let touchLastTime = 0;
		let touchVelocityY = 0;
		let touchScrollTopAtStart = 0;
		let touchMode: 'none' | 'scroll' | 'drag' = 'none';

		const onTouchStart = (e: TouchEvent) => {
			if (!product || isClosing || e.touches.length !== 1) return;
			const t = e.touches[0];
			touchStartX = t.clientX;
			touchStartY = t.clientY;
			touchLastY = t.clientY;
			touchLastTime = performance.now();
			touchVelocityY = 0;
			touchScrollTopAtStart = el.scrollTop;
			touchMode = 'none';
		};

		const onTouchMove = (e: TouchEvent) => {
			if (!product || isClosing || e.touches.length !== 1) return;
			const t = e.touches[0];
			const dx = t.clientX - touchStartX;
			const dy = t.clientY - touchStartY;

			if (touchMode === 'scroll') return;

			if (touchMode === 'none') {
				if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
				if (Math.abs(dx) >= Math.abs(dy)) {
					touchMode = 'scroll';
					return;
				}
				if (touchScrollTopAtStart > 0 || el.scrollTop > 0 || dy <= 0) {
					touchMode = 'scroll';
					return;
				}
				touchMode = 'drag';
				isDragging = true;
				touchStartY = t.clientY;
				touchLastY = t.clientY;
				touchLastTime = performance.now();
			}

			if (e.cancelable) e.preventDefault();

			const deltaY = t.clientY - touchStartY;
			offsetY = deltaY < 0 ? Math.max(-40, deltaY * 0.15) : deltaY;

			const now = performance.now();
			const dt = Math.max(1, now - touchLastTime);
			touchVelocityY = (t.clientY - touchLastY) / dt;
			touchLastY = t.clientY;
			touchLastTime = now;

			const h = Math.max(300, sheetEl?.offsetHeight || 700);
			setBackgroundScale(Math.max(0, offsetY / h), true);
		};

		const onTouchEnd = () => {
			if (touchMode !== 'drag') {
				touchMode = 'none';
				return;
			}
			touchMode = 'none';
			isDragging = false;
			const h = Math.max(300, sheetEl?.offsetHeight || 700);
			if (offsetY > h * 0.25 || touchVelocityY > 0.55) {
				triggerClose();
			} else {
				offsetY = 0;
				setBackgroundScale(0, false);
			}
		};

		el.addEventListener('touchstart', onTouchStart, { passive: true });
		el.addEventListener('touchmove', onTouchMove, { passive: false });
		el.addEventListener('touchend', onTouchEnd, { passive: true });
		el.addEventListener('touchcancel', onTouchEnd, { passive: true });

		return () => {
			el.removeEventListener('touchstart', onTouchStart);
			el.removeEventListener('touchmove', onTouchMove);
			el.removeEventListener('touchend', onTouchEnd);
			el.removeEventListener('touchcancel', onTouchEnd);
		};
	});

	$effect(() => {
		const currentId = product?.id ?? null;
		if (currentId !== null) {
			const isOpeningFromClosed = previousProductId === null;
			previousProductId = currentId;

			isClosing = false;
			offsetY = 0;
			copied = false;
			acquireScrollLock();

			if (isOpeningFromClosed) {
				if (reducedMotion()) {
					isOpening = false;
					setBackgroundScale(0, false);
				} else {
					isOpening = true;
					requestAnimationFrame(() => {
						requestAnimationFrame(() => {
							isOpening = false;
							setBackgroundScale(0, false);
						});
					});
				}
			}

			void tick().then(() => {
				if (scrollEl) scrollEl.scrollTop = 0;
			});
		} else {
			previousProductId = null;
			isOpening = false;
			isClosing = false;
			offsetY = 0;
			releaseScrollLock();
			resetBackgroundScale();
		}
	});

	$effect(() => {
		if (!product?.reserved_until) return;
		nowMs = Date.now();
		const id = setInterval(() => {
			nowMs = Date.now();
		}, 1000);
		return () => clearInterval(id);
	});

	let dragProgress = $derived.by(() => {
		if (!sheetEl || offsetY <= 0) return 0;
		const h = Math.max(300, sheetEl.offsetHeight);
		return Math.min(1, offsetY / h);
	});

	let backdropOpacity = $derived(isOpening || isClosing ? 0 : Math.max(0, 0.78 * (1 - dragProgress)));

	function triggerClose() {
		if (isClosing) return;
		isClosing = true;
		isDragging = false;
		setBackgroundScale(1);
		if (reducedMotion()) {
			offsetY = 0;
			releaseScrollLock();
			resetBackgroundScale();
			onClose();
			return;
		}
		const h = sheetEl?.offsetHeight || 720;
		offsetY = h;
		setTimeout(() => {
			releaseScrollLock();
			resetBackgroundScale();
			onClose();
		}, 260);
	}

	function handlePointerDown(e: PointerEvent, source: 'handle' | 'content') {
		if (!product || isClosing) return;
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		if (source === 'content' && scrollEl && scrollEl.scrollTop > 0) return;

		activePointerId = e.pointerId;
		dragOrigin = source;
		startY = e.clientY;
		lastY = e.clientY;
		lastTime = performance.now();
		velocityY = 0;
		contentDragArmed = source === 'handle';

		if (source === 'handle') {
			handleActive = true;
			isDragging = true;
			try {
				(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
			} catch {
				// Ignore capture fallback
			}
		}
	}

	function handlePointerMove(e: PointerEvent) {
		if (activePointerId !== e.pointerId || !dragOrigin) return;

		const deltaY = e.clientY - startY;

		if (dragOrigin === 'content' && !contentDragArmed) {
			if (scrollEl && scrollEl.scrollTop > 0) {
				activePointerId = null;
				dragOrigin = null;
				return;
			}
			if (deltaY > 6) {
				contentDragArmed = true;
				isDragging = true;
				startY = e.clientY;
				lastY = e.clientY;
				lastTime = performance.now();
			} else if (deltaY < -6) {
				activePointerId = null;
				dragOrigin = null;
			}
			return;
		}

		if (deltaY < 0) {
			// Rubber-band upward resistance
			offsetY = Math.max(-40, deltaY * 0.15);
		} else {
			offsetY = deltaY;
		}

		const now = performance.now();
		const dt = Math.max(1, now - lastTime);
		velocityY = (e.clientY - lastY) / dt;
		lastY = e.clientY;
		lastTime = now;

		const h = Math.max(300, sheetEl?.offsetHeight || 700);
		setBackgroundScale(Math.max(0, offsetY / h), true);
	}

	function handlePointerUp(e: PointerEvent) {
		if (activePointerId !== e.pointerId) return;
		const wasDragging = isDragging;
		activePointerId = null;
		dragOrigin = null;
		contentDragArmed = false;
		handleActive = false;
		isDragging = false;

		if (!wasDragging) return;

		const h = Math.max(300, sheetEl?.offsetHeight || 700);
		if (offsetY > h * 0.25 || velocityY > 0.55) {
			triggerClose();
		} else {
			offsetY = 0;
			setBackgroundScale(0, false);
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (!product || isClosing || lightboxOpen) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			triggerClose();
		} else if (e.key === 'ArrowLeft' && hasPrev) {
			e.preventDefault();
			onNavigate(-1);
		} else if (e.key === 'ArrowRight' && hasNext) {
			e.preventDefault();
			onNavigate(1);
		}
	}

	let images = $derived(product ? getProductImages(product) : []);
	let available = $derived(product ? isProductAvailable(product, nowMs) : false);
	let reservedNow = $derived(product ? isProductReserved(product, nowMs) : false);
	let displayCategory = $derived(product ? getDisplayCategory(product.category) : '');
	let inList = $derived(product ? isInGarimpoList(product.id, listItems) : false);
	let canonicalProductUrl = $derived(
		product && typeof window !== 'undefined'
			? `${window.location.origin}/peca/${product.id}`
			: product
				? `https://agaragem.online/peca/${product.id}`
				: ''
	);
	let whatsappUrl = $derived(
		product ? buildSingleProductWhatsAppUrl(product, canonicalProductUrl) : '#'
	);

	function handleListAction() {
		if (!product || !available) return;
		if (inList) {
			triggerClose();
			openDrawer();
		} else {
			addToGarimpo(product);
		}
	}

	async function handleShare() {
		if (!product || typeof window === 'undefined') return;
		const shareUrl = `${window.location.origin}/peca/${product.id}`;
		const isMobileTouch = window.matchMedia('(pointer: coarse)').matches;

		if (isMobileTouch && navigator.share) {
			try {
				await navigator.share({
					title: `${product.title} — ${formatPrice(product.price)} | A Garagem`,
					text: `${product.title} (${displayCategory}) por ${formatPrice(product.price)} na A Garagem.`,
					url: shareUrl
				});
				return;
			} catch {
				// Fall through to clipboard copy
			}
		}

		try {
			if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(shareUrl);
				copied = true;
				setTimeout(() => (copied = false), 2200);
				return;
			}
		} catch {
			// Fall back to execCommand below (iOS Safari non-HTTPS / restricted contexts)
		}

		try {
			const ta = document.createElement('textarea');
			ta.value = shareUrl;
			ta.setAttribute('readonly', '');
			ta.style.position = 'fixed';
			ta.style.opacity = '0';
			document.body.appendChild(ta);
			ta.select();
			ta.setSelectionRange(0, ta.value.length);
			const ok = document.execCommand('copy');
			ta.remove();
			if (ok) {
				copied = true;
				setTimeout(() => (copied = false), 2200);
			}
		} catch {
			// Ignore clipboard failures
		}
	}

	let sheetTransform = $derived(
		isOpening
			? 'translate3d(0, 100%, 0)'
			: isClosing || isDragging || offsetY !== 0
				? `translate3d(0, ${offsetY}px, 0)`
				: 'none'
	);
</script>

<svelte:window
	onkeydown={handleKeydown}
	onpointermove={handlePointerMove}
	onpointerup={handlePointerUp}
	onpointercancel={handlePointerUp}
/>

{#if product}
	<div
		use:portal
		class="fixed inset-0 z-[75] flex items-end justify-center px-0 lg:px-6"
		role="dialog"
		aria-modal="true"
		aria-label={product.title}
	>
		<!-- Backdrop -->
		<button
			type="button"
			onclick={triggerClose}
			aria-label="Fechar visualização da peça"
			tabindex="-1"
			class="fixed inset-0 bg-[var(--backdrop-bg)] cursor-default {isDragging
				? ''
				: 'transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'}"
			style={`opacity: ${backdropOpacity};`}
		></button>

		<!-- Bottom Sheet Panel -->
		<section
			bind:this={sheetEl}
			class="relative z-10 w-full max-w-[1120px] h-[90vh] h-[90dvh] lg:h-[88vh] lg:h-[88dvh] max-h-[92vh] max-h-[92dvh] bg-[var(--bg-sheet)] border-t border-x border-[var(--border-strong)] flex flex-col will-change-transform {isDragging
				? ''
				: 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'}"
			style={`transform: ${sheetTransform};`}
		>
			<!-- Drag Handle & Fixed Header -->
			<header class="shrink-0 border-b border-[var(--border-hairline)] bg-[var(--bg-sheet)]">
				<!-- Dedicated 44px Drag Zone -->
				<div
					role="presentation"
					onpointerdown={(e) => handlePointerDown(e, 'handle')}
					onmouseenter={() => (handleActive = true)}
					onmouseleave={() => {
						if (!isDragging) handleActive = false;
					}}
					class="h-[44px] w-full flex items-center justify-center cursor-grab active:cursor-grabbing select-none touch-none"
				>
					<span
						class="w-[40px] h-[3px] transition-colors {handleActive || isDragging
							? 'bg-[var(--ink-primary)]'
							: 'bg-[var(--border-strong)]'}"
					></span>
				</div>

				<!-- Sheet Controls Row -->
				<div class="px-4 sm:px-6 pb-3 flex items-center justify-between gap-3">
					<div class="flex items-center gap-2 min-w-0 font-mono-tech text-xs">
						<span class="text-[var(--ink-secondary)] shrink-0">{formatIndex(indexNumber)}</span>
						<span class="text-[var(--ink-muted)] shrink-0">·</span>
						<span class="text-[var(--ink-primary)] truncate">{displayCategory}</span>
					</div>

					<div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
						<button
							type="button"
							disabled={!hasPrev}
							onclick={() => onNavigate(-1)}
							class="px-2.5 py-1.5 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] disabled:opacity-30 disabled:pointer-events-none font-mono-tech text-[11px] text-[var(--ink-primary)] transition-colors cursor-pointer"
							aria-label="Peça anterior"
						>
							<span class="hidden sm:inline">Anterior </span>←
						</button>
						<button
							type="button"
							disabled={!hasNext}
							onclick={() => onNavigate(1)}
							class="px-2.5 py-1.5 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] disabled:opacity-30 disabled:pointer-events-none font-mono-tech text-[11px] text-[var(--ink-primary)] transition-colors cursor-pointer"
							aria-label="Próxima peça"
						>
							<span class="hidden sm:inline">Próxima </span>→
						</button>

						<button
							type="button"
							onclick={handleShare}
							class="px-2.5 py-1.5 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] font-mono-tech text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
						>
							{copied ? 'Link copiado' : 'Compartilhar'}
						</button>

						<button
							type="button"
							onclick={triggerClose}
							class="w-8 h-8 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] font-mono-tech text-sm text-[var(--ink-primary)] flex items-center justify-center transition-colors cursor-pointer"
							aria-label="Fechar ficha da peça"
						>
							×
						</button>
					</div>
				</div>
			</header>

			<!-- Scrollable Body -->
			<div
				bind:this={scrollEl}
				onpointerdown={(e) => {
					if (e.pointerType === 'mouse') handlePointerDown(e, 'content');
				}}
				class="flex-1 overflow-y-auto overscroll-contain ios-scroll px-4 sm:px-8 py-6 sm:py-8"
			>
				<div class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
					<div class="lg:col-span-7">
						<ProductGallery
							{images}
							title={buildProductAlt(product)}
							onLightboxChange={(open) => (lightboxOpen = open)}
						/>
					</div>

					<div class="lg:col-span-5 space-y-6">
						<div class="flex items-center justify-between gap-3">
							<div class="flex items-center gap-2">
								{#if reservedNow}
									<span
										class="inline-flex items-center gap-2 px-2 py-0.5 border font-mono-tech text-[10px] uppercase tracking-[0.1em]"
										style="background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);"
									>
										Reservada — aguarda pagamento ({formatCountdown(product.reserved_until, nowMs)})
									</span>
								{:else}
									<span
										class="w-2 h-2 inline-block {available ? 'bg-[#1E5645]' : 'bg-[#E03E2D]'}"
									></span>
									<span
										class="font-mono-tech text-[11px] uppercase tracking-[0.14em] {available
											? 'text-[var(--ink-secondary)]'
											: 'text-[#E03E2D]'}"
									>
										{available ? 'Disponível' : 'Indisponível'}
									</span>
								{/if}
							</div>

							<a
								href={`/peca/${product.id}`}
								class="font-mono-tech text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
							>
								Página da peça ↗
							</a>
						</div>

						<div class="space-y-2.5">
							<h2 class="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] leading-[1.1] text-[var(--ink-primary)]">
								{product.title}
							</h2>
							<p class="font-mono-tech text-2xl font-medium text-[var(--ink-primary)]">
								{formatPrice(product.price)}
							</p>
						</div>

						<dl class="border-y border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] text-sm">
							<div class="py-2.5 flex justify-between gap-4">
								<dt class="font-mono-tech text-xs uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
									Categoria
								</dt>
								<dd class="text-[var(--ink-primary)] text-right">{displayCategory}</dd>
							</div>
							<div class="py-2.5 flex justify-between gap-4">
								<dt class="font-mono-tech text-xs uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
									Condição
								</dt>
								<dd class="text-[var(--ink-primary)] text-right">{inferItemConditionLabel(product)}</dd>
							</div>
							{#if product.size}
								<div class="py-2.5 flex justify-between gap-4">
									<dt class="font-mono-tech text-xs uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
										Tamanho
									</dt>
									<dd class="font-mono-tech text-[var(--ink-primary)] text-right">{product.size}</dd>
								</div>
							{/if}
							{#if product.color}
								<div class="py-2.5 flex justify-between gap-4">
									<dt class="font-mono-tech text-xs uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
										Cor
									</dt>
									<dd class="text-[var(--ink-primary)] text-right">{product.color}</dd>
								</div>
							{/if}
							{#if product.width}
								<div class="py-2.5 flex justify-between gap-4">
									<dt class="font-mono-tech text-xs uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
										Largura
									</dt>
									<dd class="font-mono-tech text-[var(--ink-primary)] text-right">{product.width}</dd>
								</div>
							{/if}
							{#if product.length_cm}
								<div class="py-2.5 flex justify-between gap-4">
									<dt class="font-mono-tech text-xs uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
										Comprimento
									</dt>
									<dd class="font-mono-tech text-[var(--ink-primary)] text-right">{product.length_cm}</dd>
								</div>
							{/if}
							<div class="py-2.5 flex justify-between gap-4">
								<dt class="font-mono-tech text-xs uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
									Estoque
								</dt>
								<dd class="font-mono-tech text-[var(--ink-primary)] text-right">
									{!product.quantity || product.quantity === 1
										? 'Peça única'
										: `${product.quantity} unidades`}
								</dd>
							</div>
							<div class="py-2.5 flex justify-between gap-4">
								<dt class="font-mono-tech text-xs uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
									Origem
								</dt>
								<dd class="font-mono-tech text-[var(--ink-primary)] text-right">
									{getOriginLabel(product.origin_zip)}
								</dd>
							</div>
							<div class="py-2.5 flex justify-between gap-4">
								<dt class="font-mono-tech text-xs uppercase tracking-[0.08em] text-[var(--ink-secondary)]">
									Entrega
								</dt>
								<dd class="font-mono-tech text-[var(--ink-primary)] text-right tabular-nums">
									{!storeSettings.manausOnly &&
									storeSettings.nationalShippingEnabled &&
									product.allow_national_shipping
										? `Manaus (${formatCents(storeSettings.flatShippingManausCents)}) + Envio Brasil`
										: `Manaus (AM) · ${formatCents(storeSettings.flatShippingManausCents)}`}
								</dd>
							</div>
						</dl>

						{#if product.description}
							<div class="space-y-1.5">
								<p class="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
									Notas da curadoria
								</p>
								<p class="text-sm text-[var(--ink-body)] leading-relaxed max-w-prose whitespace-pre-line">
									{product.description}
								</p>
							</div>
						{/if}

						<!-- Desktop Actions -->
						<div class="hidden lg:block space-y-3 pt-2">
							{#if isProductAvailable(product, nowMs)}
								<a
									href={`/checkout?item=${product.id}`}
									class="w-full py-3.5 px-5 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-sm font-semibold tracking-tight flex items-center justify-center gap-2 transition-colors"
								>
									Comprar agora ↗
								</a>
								<button
									type="button"
									onclick={handleListAction}
									class="w-full py-3 px-5 border transition-colors text-sm font-medium cursor-pointer {inList
										? 'border-[#1E5645] bg-[#1E5645]/15 text-[var(--ink-primary)]'
										: 'border-[var(--border-strong)] bg-transparent text-[var(--ink-primary)] hover:border-[var(--ink-primary)]'}"
								>
									{inList ? 'Na Lista de Garimpo — Abrir Lista' : '+ Lista de Garimpo'}
								</button>
								<div class="pt-1 flex items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
									<span>Pagamento via Pix ou Cartão (AbacatePay)</span>
									<a
										href={whatsappUrl}
										target="_blank"
										rel="noopener noreferrer"
										class="font-mono-tech text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] underline underline-offset-4 shrink-0"
									>
										Dúvidas pelo WhatsApp ↗
									</a>
								</div>
							{:else if isProductReserved(product, nowMs)}
								<div
									class="w-full py-3.5 px-5 border text-xs font-mono-tech text-center uppercase tracking-wider"
									style="background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);"
								>
									Reservada — aguarda pagamento ({formatCountdown(product.reserved_until, nowMs)})
								</div>
							{:else}
								<div class="w-full py-3.5 px-5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] text-xs font-mono-tech text-center uppercase tracking-wider">
									Peça Indisponível no Momento
								</div>
							{/if}
						</div>
					</div>
				</div>
			</div>

			<!-- Sticky Mobile Action Bar (thumb-friendly) -->
			<footer class="lg:hidden shrink-0 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 pt-3 pb-safe space-y-2">
				{#if isProductAvailable(product, nowMs)}
					<div class="grid grid-cols-12 gap-2">
						<a
							href={`/checkout?item=${product.id}`}
							class="col-span-7 py-3 px-3 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-semibold tracking-tight flex items-center justify-center"
						>
							Comprar agora ↗
						</a>
						<button
							type="button"
							onclick={handleListAction}
							class="col-span-5 py-3 px-2 border text-xs font-mono-tech cursor-pointer {inList
								? 'border-[#1E5645] bg-[#1E5645]/20 text-[var(--ink-primary)]'
								: 'border-[var(--border-strong)] text-[var(--ink-primary)]'}"
						>
							{inList ? 'Na Lista' : '+ Lista'}
						</button>
					</div>
					<div class="text-center">
						<a
							href={whatsappUrl}
							target="_blank"
							rel="noopener noreferrer"
							class="font-mono-tech text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] underline underline-offset-4"
						>
							Dúvidas pelo WhatsApp ↗
						</a>
					</div>
				{:else if isProductReserved(product, nowMs)}
					<div
						class="py-2.5 px-3 border text-center font-mono-tech text-[11px] uppercase"
						style="background: var(--status-reserved-bg); border-color: var(--status-reserved-border); color: var(--status-reserved-text);"
					>
						Reservada — aguarda pagamento ({formatCountdown(product.reserved_until, nowMs)})
					</div>
				{:else}
					<div class="py-2.5 text-center font-mono-tech text-xs uppercase text-[#E03E2D]">
						Peça Indisponível no Momento
					</div>
				{/if}
			</footer>
		</section>
	</div>
{/if}
