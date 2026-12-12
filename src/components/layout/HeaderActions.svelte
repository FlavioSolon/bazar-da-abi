<script lang="ts">
	import { onMount } from 'svelte';
	import { garimpoCount } from '../../stores/garimpo';
	import { openDrawer, openSearch } from '../../stores/ui';

	let count = $state(0);
	let theme = $state<'light' | 'dark'>('light');

	function syncThemeDom(next: 'light' | 'dark') {
		if (typeof document === 'undefined') return;
		if (next === 'dark') {
			document.documentElement.dataset.theme = 'dark';
		} else {
			delete document.documentElement.dataset.theme;
		}
		const meta = document.getElementById('theme-color-meta');
		if (meta) {
			meta.setAttribute('content', next === 'dark' ? '#060606' : '#FAF9F6');
		}
	}

	function toggleTheme() {
		const next: 'light' | 'dark' = theme === 'dark' ? 'light' : 'dark';
		theme = next;
		syncThemeDom(next);
		try {
			localStorage.setItem('agaragem_theme', next);
		} catch {
			// Ignore storage errors
		}
	}

	onMount(() => {
		theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

		const unsubscribe = garimpoCount.subscribe((val) => {
			count = val;
		});

		const handleGlobalKeydown = (e: KeyboardEvent) => {
			const target = e.target as HTMLElement | null;
			const isTyping =
				target &&
				(target.tagName === 'INPUT' ||
					target.tagName === 'TEXTAREA' ||
					target.tagName === 'SELECT' ||
					target.isContentEditable);

			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
				e.preventDefault();
				openSearch();
				return;
			}

			if (!isTyping && e.key === '/') {
				e.preventDefault();
				openSearch();
			}
		};

		window.addEventListener('keydown', handleGlobalKeydown);
		return () => {
			unsubscribe();
			window.removeEventListener('keydown', handleGlobalKeydown);
		};
	});
</script>

<div class="flex items-center gap-2 sm:gap-4">
	<button
		type="button"
		onclick={toggleTheme}
		class="inline-flex items-center gap-1.5 px-2 py-1.5 border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer font-mono-tech text-[11px]"
		aria-label={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
		title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
	>
		{#if theme === 'dark'}
			<svg
				width="13"
				height="13"
				viewBox="0 0 16 16"
				fill="none"
				stroke="currentColor"
				stroke-width="1.4"
				aria-hidden="true"
			>
				<circle cx="8" cy="8" r="3.2" />
				<path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" />
			</svg>
			<span class="hidden md:inline">Claro</span>
		{:else}
			<svg
				width="13"
				height="13"
				viewBox="0 0 16 16"
				fill="none"
				stroke="currentColor"
				stroke-width="1.4"
				aria-hidden="true"
			>
				<path d="M13.2 9.8A5.5 5.5 0 0 1 6.2 2.8a5.5 5.5 0 1 0 7 7Z" />
			</svg>
			<span class="hidden md:inline">Escuro</span>
		{/if}
	</button>

	<button
		type="button"
		onclick={openSearch}
		class="text-xs sm:text-[13px] font-medium tracking-[0.02em] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors inline-flex items-center gap-2 cursor-pointer"
		aria-label="Abrir busca do acervo (atalho / ou Cmd+K)"
	>
		<span>Buscar</span>
		<kbd
			class="hidden lg:inline-block font-mono-tech text-[10px] text-[var(--ink-muted)] border border-[var(--border-hairline)] px-1.5 py-0.5 leading-none"
		>
			/
		</kbd>
	</button>

	<button
		type="button"
		onclick={openDrawer}
		class="text-xs sm:text-[13px] font-medium tracking-[0.02em] px-2.5 py-1.5 border transition-colors cursor-pointer font-mono-tech tabular-nums {count >
		0
			? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)]'
			: 'bg-transparent text-[var(--ink-primary)] border-[var(--border-strong)] hover:border-[var(--ink-primary)]'}"
		aria-label="Abrir Lista de Garimpo"
	>
		Lista ({count})
	</button>
</div>
