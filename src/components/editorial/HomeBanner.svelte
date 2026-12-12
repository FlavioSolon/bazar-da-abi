<script lang="ts">
	import { onMount } from 'svelte';
	import { BRAND_CHANNELS } from '../../lib/catalog';
	import type { HomeBannerConfig } from '../../lib/siteConfig';

	interface Props {
		banner: HomeBannerConfig;
		preview?: boolean;
	}

	let { banner, preview = false }: Props = $props();

	let videoEl: HTMLVideoElement | null = $state(null);
	let isPaused = $state(false);
	let secondaryBroken = $state(false);

	let glowStyle = $derived.by(() => {
		if (banner.accentTone === 'burgundy') {
			return 'radial-gradient(ellipse 68% 58% at 72% 28%, var(--glow-burgundy) 0%, transparent 75%)';
		}
		if (banner.accentTone === 'olive') {
			return 'radial-gradient(ellipse 68% 58% at 72% 28%, var(--glow-olive) 0%, transparent 75%)';
		}
		return 'radial-gradient(ellipse 68% 58% at 72% 28%, var(--glow-obsidian) 0%, transparent 72%)';
	});

	let showChannelChipCta = $derived(
		Boolean(
			banner.secondaryCtaHref &&
				!banner.secondaryCtaHref.includes('whatsapp.com/channel/')
		)
	);

	$effect(() => {
		banner.secondaryImageUrl;
		secondaryBroken = false;
	});

	$effect(() => {
		const el = videoEl;
		const src = banner.mediaUrl;
		if (!el || banner.mediaType !== 'video' || !src) return;

		const reduced =
			typeof window !== 'undefined' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches;

		el.muted = true;
		if (reduced) {
			el.pause();
			isPaused = true;
		} else {
			el.play()
				.then(() => {
					isPaused = false;
				})
				.catch(() => {
					isPaused = true;
				});
		}
	});

	onMount(() => {
		if (videoEl && banner.mediaType === 'video') {
			videoEl.muted = true;
		}
	});

	function togglePlayback() {
		if (!videoEl) return;
		if (videoEl.paused) {
			videoEl.play().then(() => (isPaused = false)).catch(() => {});
		} else {
			videoEl.pause();
			isPaused = true;
		}
	}

	function handleAnchorClick(e: MouseEvent, href: string) {
		if (!href.startsWith('#') || typeof document === 'undefined') return;
		e.preventDefault();
		const target = document.getElementById(href.slice(1));
		target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
</script>

<section
	aria-label="Destaque da Garagem"
	class="relative border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] overflow-hidden"
>
	<div
		class="pointer-events-none absolute inset-0"
		style={`background: ${glowStyle};`}
		aria-hidden="true"
	></div>
	<div
		class="hidden md:block doodle-texture pointer-events-none absolute inset-0 opacity-[0.03]"
		aria-hidden="true"
	></div>

	<div class="relative max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-11">
		<div class="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-12 items-center">
			<!-- Editorial Copy Column -->
			<div class="lg:col-span-7 flex flex-col justify-between gap-5 sm:gap-6">
				<div class="space-y-3.5 sm:space-y-4">
					{#if banner.eyebrow}
						<div class="flex flex-wrap items-center gap-3">
							<span
								class="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[var(--ink-primary)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 inline-block"
							>
								{banner.eyebrow}
							</span>
							<span class="font-mono-tech text-[11px] text-[var(--ink-secondary)]">
								Manaus · Amazonas
							</span>
						</div>
					{/if}

					{#if preview}
						<h2 class="text-2xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.06] text-[var(--ink-primary)] max-w-2xl">
							{banner.title}
						</h2>
					{:else}
						<h1 class="text-2xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.06] text-[var(--ink-primary)] max-w-2xl">
							{banner.title}
						</h1>
					{/if}

					{#if banner.subtitle}
						<p class="text-sm sm:text-base text-[var(--ink-body)] max-w-xl leading-relaxed">
							{banner.subtitle}
						</p>
					{/if}
				</div>

				<div class="flex flex-wrap items-center gap-2.5 sm:gap-3">
					{#if banner.ctaLabel && banner.ctaHref}
						{@const isInternalHash = banner.ctaHref.startsWith('#')}
						{@const isExternal = /^https?:\/\//i.test(banner.ctaHref)}
						<a
							href={banner.ctaHref}
							target={isExternal ? '_blank' : undefined}
							rel={isExternal ? 'noopener noreferrer' : undefined}
							onclick={isInternalHash ? (e) => handleAnchorClick(e, banner.ctaHref) : undefined}
							class="px-5 py-3 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-xs sm:text-sm font-semibold tracking-tight transition-colors inline-flex items-center gap-2"
						>
							<span>{banner.ctaLabel}</span>
							<span aria-hidden="true">{isExternal ? '↗' : '↓'}</span>
						</a>
					{/if}

					{#if banner.secondaryCtaLabel && banner.secondaryCtaHref}
						{@const isSecondaryHash = banner.secondaryCtaHref.startsWith('#')}
						{@const isSecondaryExternal = /^https?:\/\//i.test(banner.secondaryCtaHref)}
						<a
							href={banner.secondaryCtaHref}
							target={isSecondaryExternal ? '_blank' : undefined}
							rel={isSecondaryExternal ? 'noopener noreferrer' : undefined}
							onclick={isSecondaryHash
								? (e) => handleAnchorClick(e, banner.secondaryCtaHref)
								: undefined}
							class="px-4 sm:px-5 py-3 border border-[var(--border-strong)] bg-[var(--bg-canvas)] hover:border-[var(--ink-primary)] text-[var(--ink-primary)] text-xs sm:text-sm font-medium tracking-tight transition-colors inline-flex items-center gap-2"
						>
							<span>{banner.secondaryCtaLabel}</span>
							<span aria-hidden="true">{isSecondaryExternal ? '↗' : '→'}</span>
						</a>
					{/if}

					{#if showChannelChipCta}
						<a
							href={BRAND_CHANNELS.whatsappChannel}
							target="_blank"
							rel="noopener noreferrer"
							class="px-4 sm:px-5 py-3 border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--ink-primary)] text-[var(--ink-primary)] text-xs sm:text-sm font-medium tracking-tight transition-colors inline-flex items-center gap-2"
						>
							<span>Canal de Novidades</span>
							<span aria-hidden="true">↗</span>
						</a>
					{/if}
				</div>

				<div class="pt-3 border-t border-[var(--border-hairline)] flex flex-wrap items-center gap-x-5 gap-y-2 font-mono-tech text-[11px] text-[var(--ink-secondary)]">
					<a
						href={BRAND_CHANNELS.mapsLocation}
						target="_blank"
						rel="noopener noreferrer"
						class="hover:text-[var(--ink-primary)] transition-colors"
					>
						Localização em Manaus ↗
					</a>
					<span class="text-[var(--border-strong)]" aria-hidden="true">·</span>
					<a
						href={BRAND_CHANNELS.whatsappSupport}
						target="_blank"
						rel="noopener noreferrer"
						class="hover:text-[var(--ink-primary)] transition-colors"
					>
						Atendimento Direto ↗
					</a>
					<span class="text-[var(--border-strong)]" aria-hidden="true">·</span>
					<a
						href={BRAND_CHANNELS.instagram}
						target="_blank"
						rel="noopener noreferrer"
						class="hover:text-[var(--ink-primary)] transition-colors"
					>
						@agaragem_online ↗
					</a>
				</div>
			</div>

			<!-- Editorial Campaign Media Column -->
			<div class="lg:col-span-5">
				{#if banner.secondaryImageUrl && !secondaryBroken}
					<div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
						<figure class="sm:col-span-7 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 flex flex-col">
							<div class="relative aspect-[4/5] sm:aspect-[9/14] max-h-[320px] sm:max-h-[400px] bg-[var(--bg-canvas)] overflow-hidden border border-[var(--border-hairline)]">
								{#if banner.mediaType === 'video'}
									<video
										bind:this={videoEl}
										src={banner.mediaUrl}
										poster={banner.posterUrl || undefined}
										autoplay
										muted
										loop
										playsinline
										preload="metadata"
										class="w-full h-full object-cover block"
									></video>
								{:else}
									<img
										src={banner.mediaUrl}
										alt={banner.title}
										class="w-full h-full object-cover block"
										loading="eager"
										fetchpriority="high"
										decoding="async"
									/>
								{/if}
							</div>
							<figcaption class="pt-2 flex items-center justify-between gap-2 font-mono-tech text-[10px] text-[var(--ink-secondary)]">
								<span class="truncate uppercase tracking-wider">Acervo Editorial</span>
								{#if banner.mediaType === 'video'}
									<button
										type="button"
										onclick={togglePlayback}
										class="border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] px-2 py-0.5 text-[var(--ink-primary)] transition-colors cursor-pointer shrink-0"
									>
										{isPaused ? 'Reproduzir' : 'Pausar'}
									</button>
								{/if}
							</figcaption>
						</figure>

						<figure class="hidden sm:flex sm:col-span-5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 flex-col">
							<div class="relative aspect-[9/14] max-h-[400px] bg-[var(--bg-canvas)] overflow-hidden border border-[var(--border-hairline)]">
								<img
									src={banner.secondaryImageUrl}
									alt="A Garagem — Campanha comemorativa"
									onerror={() => (secondaryBroken = true)}
									class="w-full h-full object-cover block"
									loading="eager"
									decoding="async"
								/>
							</div>
							<figcaption class="pt-2 font-mono-tech text-[10px] text-[var(--ink-muted)] uppercase tracking-wider truncate">
								Edição 01 · Manaus
							</figcaption>
						</figure>
					</div>
				{:else}
					<figure class="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 flex flex-col">
						<div class="relative max-h-[340px] sm:max-h-[400px] aspect-[4/5] bg-[var(--bg-canvas)] overflow-hidden border border-[var(--border-hairline)]">
							{#if banner.mediaType === 'video'}
								<video
									bind:this={videoEl}
									src={banner.mediaUrl}
									poster={banner.posterUrl || undefined}
									autoplay
									muted
									loop
									playsinline
									preload="metadata"
									class="w-full h-full object-cover block"
								></video>
							{:else}
								<img
									src={banner.mediaUrl}
									alt={banner.title}
									class="w-full h-full object-cover block"
									loading="eager"
									fetchpriority="high"
									decoding="async"
								/>
							{/if}
						</div>
						<figcaption class="pt-2.5 flex items-center justify-between gap-2 font-mono-tech text-[10px] text-[var(--ink-secondary)]">
							<span class="truncate uppercase tracking-wider">Destaque A Garagem</span>
							{#if banner.mediaType === 'video'}
								<button
									type="button"
									onclick={togglePlayback}
									class="border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] px-2 py-0.5 text-[var(--ink-primary)] transition-colors cursor-pointer shrink-0"
								>
									{isPaused ? 'Reproduzir' : 'Pausar'}
								</button>
							{/if}
						</figcaption>
					</figure>
				{/if}
			</div>
		</div>
	</div>
</section>
