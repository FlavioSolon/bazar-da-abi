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
			return 'radial-gradient(ellipse 68% 58% at 72% 28%, rgba(110, 24, 38, 0.30) 0%, rgba(110, 24, 38, 0.08) 45%, rgba(6, 6, 6, 0) 75%)';
		}
		if (banner.accentTone === 'olive') {
			return 'radial-gradient(ellipse 68% 58% at 72% 28%, rgba(38, 68, 46, 0.30) 0%, rgba(38, 68, 46, 0.08) 45%, rgba(6, 6, 6, 0) 75%)';
		}
		return 'radial-gradient(ellipse 68% 58% at 72% 28%, rgba(244, 243, 238, 0.06) 0%, rgba(6, 6, 6, 0) 72%)';
	});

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
	class="relative border-b border-[#222220] bg-[#060606] overflow-hidden"
>
	<div
		class="pointer-events-none absolute inset-0"
		style={`background: ${glowStyle};`}
		aria-hidden="true"
	></div>
	<div
		class="doodle-texture pointer-events-none absolute inset-0 opacity-[0.03]"
		aria-hidden="true"
	></div>

	<div class="relative max-w-[1440px] mx-auto px-4 sm:px-8 py-8 sm:py-12">
		<div class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
			<!-- Editorial Copy Column -->
			<div class="lg:col-span-7 flex flex-col justify-between gap-6">
				<div class="space-y-4 sm:space-y-5">
					{#if banner.eyebrow}
						<div class="flex flex-wrap items-center gap-3">
							<span
								class="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#F4F3EE] border border-[#363632] bg-[#0F0F0E] px-2.5 py-1 inline-block"
							>
								{banner.eyebrow}
							</span>
							<span class="font-mono-tech text-[11px] text-[#8A8A84]">
								Manaus · Amazonas
							</span>
						</div>
					{/if}

					{#if preview}
						<h2 class="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.06] text-[#F4F3EE] max-w-2xl">
							{banner.title}
						</h2>
					{:else}
						<h1 class="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.06] text-[#F4F3EE] max-w-2xl">
							{banner.title}
						</h1>
					{/if}

					{#if banner.subtitle}
						<p class="text-sm sm:text-base text-[#B8B7B0] max-w-xl leading-relaxed">
							{banner.subtitle}
						</p>
					{/if}
				</div>

				<div class="flex flex-wrap items-center gap-3">
					{#if banner.ctaLabel && banner.ctaHref}
						{@const isInternalHash = banner.ctaHref.startsWith('#')}
						{@const isExternal = /^https?:\/\//i.test(banner.ctaHref)}
						<a
							href={banner.ctaHref}
							target={isExternal ? '_blank' : undefined}
							rel={isExternal ? 'noopener noreferrer' : undefined}
							onclick={isInternalHash ? (e) => handleAnchorClick(e, banner.ctaHref) : undefined}
							class="px-5 py-3 bg-[#F4F3EE] text-[#060606] hover:bg-white text-xs sm:text-sm font-semibold tracking-tight transition-colors inline-flex items-center gap-2"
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
							class="px-5 py-3 border border-[#363632] bg-[#0A0A0A]/80 hover:border-[#F4F3EE] text-[#F4F3EE] text-xs sm:text-sm font-medium tracking-tight transition-colors inline-flex items-center gap-2"
						>
							<span>{banner.secondaryCtaLabel}</span>
							<span aria-hidden="true">{isSecondaryExternal ? '↗' : '→'}</span>
						</a>
					{/if}
				</div>

				<div class="pt-3 border-t border-[#222220] flex flex-wrap items-center gap-x-5 gap-y-2 font-mono-tech text-[11px] text-[#8A8A84]">
					<a
						href={BRAND_CHANNELS.whatsappChannel}
						target="_blank"
						rel="noopener noreferrer"
						class="hover:text-[#F4F3EE] transition-colors"
					>
						Canal de Novidades ↗
					</a>
					<span class="text-[#363632]" aria-hidden="true">·</span>
					<a
						href={BRAND_CHANNELS.mapsLocation}
						target="_blank"
						rel="noopener noreferrer"
						class="hover:text-[#F4F3EE] transition-colors"
					>
						Localização em Manaus ↗
					</a>
					<span class="text-[#363632]" aria-hidden="true">·</span>
					<a
						href={BRAND_CHANNELS.whatsappSupport}
						target="_blank"
						rel="noopener noreferrer"
						class="hover:text-[#F4F3EE] transition-colors"
					>
						Atendimento Direto ↗
					</a>
				</div>
			</div>

			<!-- Editorial Campaign Media Column -->
			<div class="lg:col-span-5">
				{#if banner.secondaryImageUrl && !secondaryBroken}
					<div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
						<figure class="sm:col-span-7 border border-[#222220] bg-[#0F0F0E] p-2 flex flex-col">
							<div class="relative aspect-[9/14] max-h-[380px] sm:max-h-[420px] bg-[#060606] overflow-hidden border border-[#222220]">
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
									/>
								{/if}
							</div>
							<figcaption class="pt-2 flex items-center justify-between gap-2 font-mono-tech text-[10px] text-[#8A8A84]">
								<span class="truncate uppercase tracking-wider">Acervo Editorial</span>
								{#if banner.mediaType === 'video'}
									<button
										type="button"
										onclick={togglePlayback}
										class="border border-[#222220] hover:border-[#F4F3EE] px-2 py-0.5 text-[#F4F3EE] transition-colors cursor-pointer shrink-0"
									>
										{isPaused ? 'Reproduzir' : 'Pausar'}
									</button>
								{/if}
							</figcaption>
						</figure>

						<figure class="hidden sm:flex sm:col-span-5 border border-[#222220] bg-[#0F0F0E] p-2 flex-col">
							<div class="relative aspect-[9/14] max-h-[420px] bg-[#060606] overflow-hidden border border-[#222220]">
								<img
									src={banner.secondaryImageUrl}
									alt="A Garagem — Campanha comemorativa"
									onerror={() => (secondaryBroken = true)}
									class="w-full h-full object-cover block"
									loading="eager"
								/>
							</div>
							<figcaption class="pt-2 font-mono-tech text-[10px] text-[#5A5A55] uppercase tracking-wider truncate">
								Edição 01 · Manaus
							</figcaption>
						</figure>
					</div>
				{:else}
					<figure class="border border-[#222220] bg-[#0F0F0E] p-2.5 flex flex-col">
						<div class="relative max-h-[420px] aspect-[4/5] bg-[#060606] overflow-hidden border border-[#222220]">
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
								/>
							{/if}
						</div>
						<figcaption class="pt-2.5 flex items-center justify-between gap-2 font-mono-tech text-[10px] text-[#8A8A84]">
							<span class="truncate uppercase tracking-wider">Destaque A Garagem</span>
							{#if banner.mediaType === 'video'}
								<button
									type="button"
									onclick={togglePlayback}
									class="border border-[#222220] hover:border-[#F4F3EE] px-2 py-0.5 text-[#F4F3EE] transition-colors cursor-pointer shrink-0"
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
