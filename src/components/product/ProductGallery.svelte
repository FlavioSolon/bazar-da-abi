<script lang="ts">
	import { onDestroy } from 'svelte';
	import { lockPageScroll, unlockPageScroll } from '../../lib/scrollLock';

	interface Props {
		images?: string[];
		title?: string;
		onLightboxChange?: (open: boolean) => void;
	}

	let { images = [], title = 'Peça A Garagem', onLightboxChange }: Props = $props();

	let currentIndex = $state(0);
	let lightboxOpen = $state(false);
	let brokenImages = $state<Record<string, boolean>>({});
	let touchStartX = 0;
	let touchStartY = 0;
	let hasLightboxLock = false;

	function portal(node: HTMLElement) {
		document.body.appendChild(node);
		return {
			destroy() {
				node.remove();
			}
		};
	}

	$effect(() => {
		images;
		currentIndex = 0;
	});

	function setLightbox(open: boolean) {
		lightboxOpen = open;
		if (open && !hasLightboxLock) {
			hasLightboxLock = true;
			lockPageScroll();
		} else if (!open && hasLightboxLock) {
			hasLightboxLock = false;
			unlockPageScroll();
		}
		onLightboxChange?.(open);
	}

	onDestroy(() => {
		if (hasLightboxLock) {
			hasLightboxLock = false;
			unlockPageScroll();
		}
	});

	function markBroken(url?: string) {
		if (!url || brokenImages[url]) return;
		brokenImages = { ...brokenImages, [url]: true };
	}

	function prev() {
		if (images.length <= 1) return;
		currentIndex = (currentIndex - 1 + images.length) % images.length;
	}

	function next() {
		if (images.length <= 1) return;
		currentIndex = (currentIndex + 1) % images.length;
	}

	function handleTouchStart(e: TouchEvent) {
		if (e.changedTouches.length === 0) return;
		touchStartX = e.changedTouches[0].clientX;
		touchStartY = e.changedTouches[0].clientY;
	}

	function handleTouchEnd(e: TouchEvent) {
		if (e.changedTouches.length === 0) return;
		const dx = e.changedTouches[0].clientX - touchStartX;
		const dy = e.changedTouches[0].clientY - touchStartY;
		if (Math.abs(dx) <= Math.abs(dy) || Math.abs(dx) < 40) return;
		if (dx < 0) next();
		else prev();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (!lightboxOpen) return;
		if (e.key === 'Escape') {
			e.stopPropagation();
			setLightbox(false);
		}
		if (e.key === 'ArrowRight') {
			e.stopPropagation();
			next();
		}
		if (e.key === 'ArrowLeft') {
			e.stopPropagation();
			prev();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if images.length === 0}
	<div class="relative aspect-[4/5] bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center overflow-hidden">
		<div class="doodle-texture absolute inset-0 opacity-[0.05]"></div>
		<span class="relative z-10 font-mono-tech text-xs text-[var(--ink-muted)]">Sem fotografia cadastrada</span>
	</div>
{:else}
	<div class="space-y-3">
		<!-- Main Stage -->
		<div
			class="relative aspect-[4/5] bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-hidden group"
			ontouchstart={handleTouchStart}
			ontouchend={handleTouchEnd}
		>
			{#if brokenImages[images[currentIndex]]}
				<div class="relative w-full h-full flex items-center justify-center">
					<div class="doodle-texture absolute inset-0 opacity-[0.05]"></div>
					<span class="relative z-10 font-mono-tech text-xs text-[var(--ink-muted)]">Imagem indisponível</span>
				</div>
			{:else}
				<button
					type="button"
					onclick={() => setLightbox(true)}
					class="w-full h-full block cursor-zoom-in"
					aria-label="Ampliar fotografia"
				>
					<img
						src={images[currentIndex]}
						alt={`${title} — imagem ${currentIndex + 1}`}
						onerror={() => markBroken(images[currentIndex])}
						class="w-full h-full object-cover"
						loading="eager"
						fetchpriority="high"
					/>
				</button>
			{/if}

			{#if images.length > 1}
				<div
					class="absolute top-3 left-3 bg-[var(--badge-overlay-bg)] border border-[var(--border-hairline)] px-2.5 py-1 font-mono-tech text-[11px] text-[var(--ink-primary)]"
				>
					{String(currentIndex + 1).padStart(2, '0')} / {String(images.length).padStart(2, '0')}
				</div>

				<button
					type="button"
					onclick={prev}
					class="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 bg-[var(--badge-overlay-bg)] border border-[var(--border-strong)] text-[var(--ink-primary)] hover:bg-[var(--btn-primary-bg)] hover:text-[var(--btn-primary-text)] transition-colors flex items-center justify-center font-mono-tech text-sm cursor-pointer"
					aria-label="Foto anterior"
				>
					←
				</button>
				<button
					type="button"
					onclick={next}
					class="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 bg-[var(--badge-overlay-bg)] border border-[var(--border-strong)] text-[var(--ink-primary)] hover:bg-[var(--btn-primary-bg)] hover:text-[var(--btn-primary-text)] transition-colors flex items-center justify-center font-mono-tech text-sm cursor-pointer"
					aria-label="Próxima foto"
				>
					→
				</button>
			{/if}

			<span
				class="absolute bottom-3 right-3 bg-[var(--badge-overlay-bg)] border border-[var(--border-hairline)] px-2.5 py-1 font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-secondary)] pointer-events-none"
			>
				Ampliar +
			</span>
		</div>

		<!-- Thumbnail Rail -->
		{#if images.length > 1}
			<div class="grid grid-cols-3 gap-3">
				{#each images as img, idx}
					<button
						type="button"
						onclick={() => (currentIndex = idx)}
						class="aspect-[4/5] bg-[var(--bg-surface)] border overflow-hidden transition-colors cursor-pointer {idx ===
						currentIndex
							? 'border-[var(--ink-primary)]'
							: 'border-[var(--border-hairline)] opacity-60 hover:opacity-100'}"
						aria-label={`Ver imagem ${idx + 1}`}
					>
						<img src={img} alt={`${title} — miniatura ${idx + 1}`} class="w-full h-full object-cover" />
					</button>
				{/each}
			</div>
		{/if}
	</div>
{/if}

{#if lightboxOpen && images[currentIndex]}
	<div
		use:portal
		class="fixed inset-0 z-[95] bg-[#060606]/95 flex items-center justify-center p-4 sm:p-8"
		role="dialog"
		aria-modal="true"
		aria-label="Visualização ampliada"
	>
		<button
			type="button"
			onclick={() => setLightbox(false)}
			class="fixed inset-0 cursor-default"
			aria-label="Fechar ampliação"
			tabindex="-1"
		></button>

		<button
			type="button"
			onclick={() => setLightbox(false)}
			class="fixed top-5 right-5 z-20 font-mono-tech text-xs border border-[#363632] bg-[#0F0F0E] text-[#F4F3EE] px-3 py-1.5 hover:border-[#F4F3EE] cursor-pointer"
		>
			Fechar ×
		</button>

		{#if images.length > 1}
			<button
				type="button"
				onclick={prev}
				class="fixed left-4 sm:left-8 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-[#0F0F0E] border border-[#363632] text-[#F4F3EE] hover:bg-[#F4F3EE] hover:text-[#060606] font-mono-tech cursor-pointer"
				aria-label="Foto anterior"
			>
				←
			</button>
			<button
				type="button"
				onclick={next}
				class="fixed right-4 sm:right-8 top-1/2 -translate-y-1/2 z-20 w-10 h-10 bg-[#0F0F0E] border border-[#363632] text-[#F4F3EE] hover:bg-[#F4F3EE] hover:text-[#060606] font-mono-tech cursor-pointer"
				aria-label="Próxima foto"
			>
				→
			</button>
		{/if}

		<img
			src={images[currentIndex]}
			alt={title}
			class="relative z-10 max-w-full max-h-[85vh] max-h-[85dvh] object-contain border border-[#222220]"
		/>
	</div>
{/if}
