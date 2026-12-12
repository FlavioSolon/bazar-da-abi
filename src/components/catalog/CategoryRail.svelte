<script lang="ts">
	import { onMount, tick } from 'svelte';

	interface Props {
		categories: string[];
		activeCategory: string;
		onSelect: (category: string) => void;
	}

	let { categories = [], activeCategory = 'Todos', onSelect }: Props = $props();

	let trackEl: HTMLDivElement | null = $state(null);
	let canScrollLeft = $state(false);
	let canScrollRight = $state(false);
	let isDragging = $state(false);

	let pointerDown = false;
	let startX = 0;
	let startScrollLeft = 0;
	let hasMoved = false;
	let suppressNextClick = false;
	let lastX = 0;
	let lastTime = 0;
	let velocityX = 0;
	let inertiaRaf: number | null = null;

	function prefersReducedMotion(): boolean {
		return (
			typeof window !== 'undefined' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches
		);
	}

	function updateOverflowState() {
		if (!trackEl) return;
		const { scrollLeft, scrollWidth, clientWidth } = trackEl;
		canScrollLeft = scrollLeft > 2;
		canScrollRight = scrollLeft + clientWidth < scrollWidth - 2;
	}

	function stopInertia() {
		if (inertiaRaf !== null) {
			cancelAnimationFrame(inertiaRaf);
			inertiaRaf = null;
		}
	}

	function scrollByStep(direction: -1 | 1) {
		if (!trackEl) return;
		stopInertia();
		trackEl.scrollBy({
			left: direction * 240,
			behavior: prefersReducedMotion() ? 'auto' : 'smooth'
		});
	}

	function centerCategoryButton(cat: string) {
		if (!trackEl) return;
		const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(cat) : cat;
		const btn = trackEl.querySelector<HTMLElement>(`[data-cat="${escaped}"]`);
		if (!btn) return;
		btn.scrollIntoView({
			behavior: prefersReducedMotion() ? 'auto' : 'smooth',
			inline: 'center',
			block: 'nearest'
		});
	}

	function handleSelect(cat: string) {
		onSelect(cat);
		void tick().then(() => centerCategoryButton(cat));
	}

	function handlePointerDown(e: PointerEvent) {
		if (!trackEl || e.pointerType !== 'mouse' || e.button !== 0) return;
		stopInertia();
		pointerDown = true;
		hasMoved = false;
		suppressNextClick = false;
		startX = e.clientX;
		lastX = e.clientX;
		lastTime = performance.now();
		velocityX = 0;
		startScrollLeft = trackEl.scrollLeft;
	}

	function handlePointerMove(e: PointerEvent) {
		if (!pointerDown || !trackEl) return;
		const dx = e.clientX - startX;
		if (!hasMoved && Math.abs(dx) > 5) {
			hasMoved = true;
			isDragging = true;
		}
		if (!hasMoved) return;

		trackEl.scrollLeft = startScrollLeft - dx;
		const now = performance.now();
		const dt = Math.max(1, now - lastTime);
		velocityX = (e.clientX - lastX) / dt;
		lastX = e.clientX;
		lastTime = now;
		updateOverflowState();
	}

	function finishPointerDrag() {
		if (!pointerDown) return;
		pointerDown = false;
		const moved = hasMoved;
		hasMoved = false;
		isDragging = false;

		if (!moved) return;
		suppressNextClick = true;
		setTimeout(() => {
			suppressNextClick = false;
		}, 60);

		if (prefersReducedMotion() || Math.abs(velocityX) < 0.08 || !trackEl) return;
		let v = velocityX * 16;
		const step = () => {
			if (!trackEl || Math.abs(v) < 0.35) {
				inertiaRaf = null;
				return;
			}
			const prev = trackEl.scrollLeft;
			trackEl.scrollLeft -= v;
			v *= 0.92;
			updateOverflowState();
			if (trackEl.scrollLeft === prev) {
				inertiaRaf = null;
				return;
			}
			inertiaRaf = requestAnimationFrame(step);
		};
		inertiaRaf = requestAnimationFrame(step);
	}

	function handleClickCapture(e: MouseEvent) {
		if (suppressNextClick) {
			e.preventDefault();
			e.stopPropagation();
			suppressNextClick = false;
		}
	}

	onMount(() => {
		if (!trackEl) return;
		updateOverflowState();

		const ro = new ResizeObserver(() => {
			updateOverflowState();
		});
		ro.observe(trackEl);

		const onWheel = (e: WheelEvent) => {
			if (!trackEl) return;
			const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
			if (delta === 0) return;

			const maxScroll = trackEl.scrollWidth - trackEl.clientWidth;
			if (maxScroll <= 1) return;

			const atStart = trackEl.scrollLeft <= 1 && delta < 0;
			const atEnd = trackEl.scrollLeft >= maxScroll - 1 && delta > 0;
			if (atStart || atEnd) return;

			e.preventDefault();
			stopInertia();
			trackEl.scrollLeft += delta;
			updateOverflowState();
		};

		trackEl.addEventListener('wheel', onWheel, { passive: false });
		window.addEventListener('pointermove', handlePointerMove);
		window.addEventListener('pointerup', finishPointerDrag);
		window.addEventListener('pointercancel', finishPointerDrag);

		if (activeCategory && activeCategory !== 'Todos') {
			void tick().then(() => centerCategoryButton(activeCategory));
		}

		return () => {
			stopInertia();
			ro.disconnect();
			trackEl?.removeEventListener('wheel', onWheel);
			window.removeEventListener('pointermove', handlePointerMove);
			window.removeEventListener('pointerup', finishPointerDrag);
			window.removeEventListener('pointercancel', finishPointerDrag);
		};
	});

	$effect(() => {
		categories;
		void tick().then(updateOverflowState);
	});
</script>

<div class="relative flex-1 min-w-0 border-b lg:border-b-0 border-[var(--border-hairline)] flex items-center">
	<!-- Left Fade -->
	{#if canScrollLeft}
		<div
			class="pointer-events-none absolute left-0 lg:left-8 top-0 bottom-0 w-10 z-10"
			style="background: linear-gradient(90deg, var(--bg-canvas) 15%, transparent 100%);"
			aria-hidden="true"
		></div>
	{/if}

	<!-- Left Desktop Arrow -->
	{#if canScrollLeft}
		<button
			type="button"
			onclick={() => scrollByStep(-1)}
			aria-label="Rolar categorias para a esquerda"
			class="hidden lg:flex items-center justify-center w-8 h-9 shrink-0 bg-[var(--bg-canvas)] border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors z-20 cursor-pointer mr-1"
		>
			<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25">
				<path d="M10 3.5L5.5 8L10 12.5" stroke-linecap="square" />
			</svg>
		</button>
	{/if}

	<!-- Scrollable Category Track -->
	<div
		bind:this={trackEl}
		onscroll={updateOverflowState}
		onpointerdown={handlePointerDown}
		onclickcapture={handleClickCapture}
		role="tablist"
		aria-label="Categorias do acervo"
		class="flex items-center gap-5 overflow-x-auto no-scrollbar ios-scroll touch-pan-x py-3 flex-1 min-w-0 {isDragging
			? 'cursor-grabbing select-none'
			: 'lg:cursor-grab'}"
	>
		{#each categories as cat}
			<button
				type="button"
				role="tab"
				data-cat={cat}
				aria-selected={activeCategory === cat}
				onclick={() => handleSelect(cat)}
				class="shrink-0 text-xs sm:text-[13px] whitespace-nowrap pb-1 border-b transition-colors cursor-pointer {activeCategory ===
				cat
					? 'text-[var(--ink-primary)] font-semibold border-[var(--ink-primary)]'
					: 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] border-transparent'}"
			>
				{cat}
			</button>
		{/each}
	</div>

	<!-- Right Fade -->
	{#if canScrollRight}
		<div
			class="pointer-events-none absolute right-0 lg:right-8 top-0 bottom-0 w-10 z-10"
			style="background: linear-gradient(270deg, var(--bg-canvas) 15%, transparent 100%);"
			aria-hidden="true"
		></div>
	{/if}

	<!-- Right Desktop Arrow -->
	{#if canScrollRight}
		<button
			type="button"
			onclick={() => scrollByStep(1)}
			aria-label="Rolar categorias para a direita"
			class="hidden lg:flex items-center justify-center w-8 h-9 shrink-0 bg-[var(--bg-canvas)] border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors z-20 cursor-pointer ml-1"
		>
			<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25">
				<path d="M6 3.5L10.5 8L6 12.5" stroke-linecap="square" />
			</svg>
		</button>
	{/if}
</div>
