<script lang="ts">
	import { onMount } from 'svelte';
	import { garimpoCount } from '../../stores/garimpo';
	import { openDrawer, openSearch } from '../../stores/ui';

	let count = $state(0);

	onMount(() => {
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

<div class="flex items-center gap-4 sm:gap-6">
	<button
		type="button"
		onclick={openSearch}
		class="text-xs sm:text-[13px] font-medium tracking-[0.02em] text-[#8A8A84] hover:text-[#F4F3EE] transition-colors inline-flex items-center gap-2 cursor-pointer"
		aria-label="Abrir busca do acervo (atalho / ou Cmd+K)"
	>
		<span>Buscar</span>
		<kbd
			class="hidden md:inline-block font-mono-tech text-[10px] text-[#5A5A55] border border-[#222220] px-1.5 py-0.5 leading-none"
		>
			/
		</kbd>
	</button>

	<button
		type="button"
		onclick={openDrawer}
		class="text-xs sm:text-[13px] font-medium tracking-[0.02em] px-2.5 py-1.5 border transition-colors cursor-pointer font-mono-tech tabular-nums {count >
		0
			? 'bg-[#F4F3EE] text-[#060606] border-[#F4F3EE]'
			: 'bg-transparent text-[#F4F3EE] border-[#363632] hover:border-[#F4F3EE]'}"
		aria-label="Abrir Lista de Garimpo"
	>
		Lista ({count})
	</button>
</div>
