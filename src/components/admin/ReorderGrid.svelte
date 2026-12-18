<script lang="ts">
	import { dndzone } from 'svelte-dnd-action';
	import { flip } from 'svelte/animate';
	import type { Product } from '../../lib/catalog';
	import { formatIndex, formatPrice, getDisplayCategory } from '../../lib/catalog';

	interface Props {
		items: Product[];
		isSaving?: boolean;
		onSave: (ordered: Product[]) => void;
		onClose: () => void;
	}

	let { items = [], isSaving = false, onSave, onClose }: Props = $props();
	let localItems = $state<Product[]>([]);

	$effect(() => {
		localItems = [...items];
	});

	function handleDndConsider(e: CustomEvent<{ items: Product[] }>) {
		localItems = e.detail.items;
	}

	function handleDndFinalize(e: CustomEvent<{ items: Product[] }>) {
		localItems = e.detail.items;
	}

	function moveItem(index: number, delta: -1 | 1) {
		const target = index + delta;
		if (target < 0 || target >= localItems.length) return;
		const copy = [...localItems];
		const [moved] = copy.splice(index, 1);
		copy.splice(target, 0, moved);
		localItems = copy;
	}

	function getSlotBadge(idx: number): string {
		if (idx === 0) return '01. HERO PRINCIPAL';
		if (idx === 1) return '02. DESTAQUE';
		if (idx === 2) return '03. DESTAQUE';
		return formatIndex(idx + 1);
	}
</script>

<div class="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 sm:p-6 mb-6 space-y-5">
	<div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
		<div>
			<p class="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[var(--ink-secondary)]">
				Curadoria da vitrine
			</p>
			<h2 class="text-lg font-semibold text-[var(--ink-primary)]">
				Ordenar Destaques e Posição ({localItems.length} visíveis)
			</h2>
			<p class="text-xs text-[var(--ink-secondary)] mt-1">
				Arraste ou use as setas. Os três primeiros itens ocupam os destaques 01, 02 e 03 da capa.
			</p>
		</div>

		<div class="flex items-center gap-2 shrink-0">
			<button
				type="button"
				onclick={onClose}
				class="px-3.5 py-2 border border-[var(--border-hairline)] font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
			>
				Cancelar
			</button>
			<button
				type="button"
				disabled={isSaving}
				onclick={() => onSave(localItems)}
				class="px-5 py-2 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-xs font-semibold disabled:opacity-50 cursor-pointer"
			>
				{isSaving ? 'Salvando...' : 'Salvar Ordem'}
			</button>
		</div>
	</div>

	<div
		use:dndzone={{ items: localItems, flipDurationMs: 220 }}
		onconsider={handleDndConsider}
		onfinalize={handleDndFinalize}
		class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3"
	>
		{#each localItems as item, idx (item.id)}
			<div
				animate:flip={{ duration: 220 }}
				class="bg-[var(--bg-sheet)] border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] cursor-move flex flex-col"
			>
				<div class="px-2.5 py-1.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-1 bg-[var(--bg-surface)]">
					<span
						class="font-mono-tech text-[10px] {idx < 3
							? 'text-[var(--ink-primary)] font-semibold'
							: 'text-[var(--ink-secondary)]'}"
					>
						{getSlotBadge(idx)}
					</span>
					<div class="flex items-center gap-1">
						<button
							type="button"
							onclick={() => moveItem(idx, -1)}
							disabled={idx === 0}
							class="font-mono-tech text-[10px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-30 px-1 cursor-pointer"
							aria-label="Mover para antes"
						>
							←
						</button>
						<button
							type="button"
							onclick={() => moveItem(idx, 1)}
							disabled={idx === localItems.length - 1}
							class="font-mono-tech text-[10px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-30 px-1 cursor-pointer"
							aria-label="Mover para depois"
						>
							→
						</button>
					</div>
				</div>

				<div class="aspect-[4/5] bg-[var(--bg-canvas)] overflow-hidden">
					{#if item.image_1}
						<img src={item.image_1} alt={item.title} class="w-full h-full object-cover" />
					{:else}
						<div class="w-full h-full flex items-center justify-center font-mono-tech text-[10px] text-[var(--ink-muted)]">
							Sem foto
						</div>
					{/if}
				</div>

				<div class="p-2.5 space-y-0.5">
					<p class="text-xs font-medium text-[var(--ink-primary)] truncate">{item.title}</p>
					<p class="font-mono-tech text-[10px] text-[var(--ink-secondary)] truncate">
						{getDisplayCategory(item.category)} · {formatPrice(item.price)}
					</p>
				</div>
			</div>
		{/each}
	</div>
</div>
