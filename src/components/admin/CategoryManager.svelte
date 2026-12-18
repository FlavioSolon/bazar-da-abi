<script lang="ts">
	import type { Product } from '../../lib/catalog';
	import { formatIndex, normalizeCategoryKey } from '../../lib/catalog';
	import type { CategoryItem } from '../../lib/siteConfig';

	interface Props {
		categories: CategoryItem[];
		products: Product[];
		onUpdated: (categories: CategoryItem[], refreshProducts?: boolean) => void;
		onNotify: (msg: string, type?: 'success' | 'error') => void;
	}

	let { categories = [], products = [], onUpdated, onNotify }: Props = $props();

	let newCategoryName = $state('');
	let isCreating = $state(false);
	let editingId = $state<string | null>(null);
	let editingName = $state('');
	let isSavingEdit = $state(false);
	let isReordering = $state(false);
	let deleteTarget = $state<CategoryItem | null>(null);
	let reassignTo = $state('Acervo');
	let isDeleting = $state(false);

	let productCounts = $derived.by(() => {
		const map: Record<string, number> = {};
		for (const cat of categories) {
			map[cat.id] = 0;
		}
		const keyToId = new Map<string, string>();
		for (const cat of categories) {
			keyToId.set(normalizeCategoryKey(cat.name), cat.id);
		}
		for (const p of products) {
			const id = keyToId.get(normalizeCategoryKey(p.category));
			if (id) map[id] = (map[id] || 0) + 1;
		}
		return map;
	});

	let reassignOptions = $derived.by(() => {
		if (!deleteTarget) return ['Acervo'];
		const others = categories
			.filter((c) => c.id !== deleteTarget?.id)
			.map((c) => c.name);
		return ['Acervo', ...others.filter((n) => normalizeCategoryKey(n) !== 'acervo')];
	});

	async function safeJson<T>(res: Response): Promise<T | null> {
		const raw = await res.text();
		if (!raw) return null;
		try {
			return JSON.parse(raw) as T;
		} catch {
			return null;
		}
	}

	async function handleCreate(e: SubmitEvent) {
		e.preventDefault();
		const trimmed = newCategoryName.trim();
		if (!trimmed || isCreating) return;
		isCreating = true;
		try {
			const res = await fetch('/api/admin/categories', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: trimmed })
			});
			const json = await safeJson<{ categories?: CategoryItem[]; error?: string }>(res);
			if (!res.ok || !json?.categories) {
				onNotify(json?.error || 'Erro ao adicionar categoria.', 'error');
				return;
			}
			newCategoryName = '';
			onUpdated(json.categories, false);
			onNotify('Categoria adicionada.');
		} catch {
			onNotify('Erro de conexão ao criar categoria.', 'error');
		} finally {
			isCreating = false;
		}
	}

	function startEdit(cat: CategoryItem) {
		editingId = cat.id;
		editingName = cat.name;
	}

	function cancelEdit() {
		editingId = null;
		editingName = '';
	}

	async function saveEdit(cat: CategoryItem) {
		const trimmed = editingName.trim();
		if (!trimmed || isSavingEdit) return;
		if (trimmed === cat.name) {
			cancelEdit();
			return;
		}
		isSavingEdit = true;
		try {
			const res = await fetch(`/api/admin/categories/${encodeURIComponent(cat.id)}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: trimmed })
			});
			const json = await safeJson<{
				categories?: CategoryItem[];
				updatedProducts?: number;
				error?: string;
			}>(res);
			if (!res.ok || !json?.categories) {
				onNotify(json?.error || 'Erro ao renomear categoria.', 'error');
				return;
			}
			const count = json.updatedProducts ?? 0;
			cancelEdit();
			onUpdated(json.categories, count > 0);
			onNotify(
				count > 0
					? `Categoria renomeada e ${count} peça(s) sincronizada(s).`
					: 'Categoria renomeada.'
			);
		} catch {
			onNotify('Erro de conexão ao renomear categoria.', 'error');
		} finally {
			isSavingEdit = false;
		}
	}

	async function moveCategory(idx: number, delta: -1 | 1) {
		const targetIdx = idx + delta;
		if (targetIdx < 0 || targetIdx >= categories.length || isReordering) return;
		isReordering = true;

		const next = [...categories];
		const [moved] = next.splice(idx, 1);
		next.splice(targetIdx, 0, moved);

		try {
			const res = await fetch('/api/admin/categories/order', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ ids: next.map((c) => c.id) })
			});
			const json = await safeJson<{ categories?: CategoryItem[]; error?: string }>(res);
			if (!res.ok || !json?.categories) {
				onNotify(json?.error || 'Erro ao reordenar categorias.', 'error');
				return;
			}
			onUpdated(json.categories, false);
		} catch {
			onNotify('Erro de conexão ao reordenar.', 'error');
		} finally {
			isReordering = false;
		}
	}

	function openDeleteModal(cat: CategoryItem) {
		deleteTarget = cat;
		reassignTo = 'Acervo';
	}

	async function confirmDelete() {
		if (!deleteTarget || isDeleting) return;
		isDeleting = true;
		const target = deleteTarget;
		try {
			const res = await fetch(`/api/admin/categories/${encodeURIComponent(target.id)}`, {
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ reassignTo })
			});
			const json = await safeJson<{
				categories?: CategoryItem[];
				reassignedProducts?: number;
				error?: string;
			}>(res);
			if (!res.ok || !json?.categories) {
				onNotify(json?.error || 'Erro ao excluir categoria.', 'error');
				return;
			}
			const moved = json.reassignedProducts ?? 0;
			deleteTarget = null;
			onUpdated(json.categories, moved > 0);
			onNotify(
				moved > 0
					? `Categoria excluída e ${moved} peça(s) movida(s) para "${reassignTo}".`
					: 'Categoria excluída.'
			);
		} catch {
			onNotify('Erro de conexão ao excluir categoria.', 'error');
		} finally {
			isDeleting = false;
		}
	}
</script>

<div class="space-y-6">
	<!-- Create Form -->
	<div class="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-4">
		<div class="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
			<div>
				<p class="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[var(--ink-secondary)]">
					Gestão de Categorias
				</p>
				<h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)] mt-0.5">
					Adicionar ou editar categorias da vitrine
				</h2>
			</div>
			<span class="font-mono-tech text-xs text-[var(--ink-muted)]">
				{categories.length} cadastrada(s)
			</span>
		</div>

		<form onsubmit={handleCreate} class="flex flex-col sm:flex-row gap-3">
			<input
				type="text"
				bind:value={newCategoryName}
				placeholder="Nome da nova categoria (ex.: Alfaiataria, Jaquetas Vintage)..."
				maxlength={60}
				required
				class="flex-1 bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
			/>
			<button
				type="submit"
				disabled={isCreating || !newCategoryName.trim()}
				class="px-5 py-2.5 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-xs font-semibold tracking-tight disabled:opacity-50 cursor-pointer shrink-0"
			>
				{isCreating ? 'Adicionando...' : '+ Adicionar Categoria'}
			</button>
		</form>

		<p class="text-xs text-[var(--ink-secondary)]">
			Renomear uma categoria atualiza automaticamente todas as peças vinculadas a ela. A aba
			<span class="font-mono-tech text-[var(--ink-primary)]">Todos</span> é fixa no início do trilho.
		</p>
	</div>

	<!-- Category List -->
	<div class="bg-[var(--bg-surface)] border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
		<div class="px-4 sm:px-5 py-3 bg-[var(--bg-sheet)] flex items-center justify-between font-mono-tech text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
			<span>Ordem no trilho &amp; nome</span>
			<span>Peças / Ações</span>
		</div>

		{#if categories.length === 0}
			<div class="py-12 text-center font-mono-tech text-sm text-[var(--ink-secondary)]">
				Nenhuma categoria cadastrada.
			</div>
		{:else}
			{#each categories as cat, idx (cat.id)}
				{@const count = productCounts[cat.id] ?? 0}
				<div class="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-surface-hover)]/60">
					<div class="flex items-center gap-3 min-w-0 flex-1">
						<span class="font-mono-tech text-xs text-[var(--ink-muted)] w-8 shrink-0">
							{formatIndex(idx + 1)}
						</span>

						{#if editingId === cat.id}
							<div class="flex items-center gap-2 flex-1 min-w-0">
								<input
									type="text"
									bind:value={editingName}
									maxlength={60}
									onkeydown={(e) => {
										if (e.key === 'Enter') {
											e.preventDefault();
											saveEdit(cat);
										} else if (e.key === 'Escape') {
											cancelEdit();
										}
									}}
									class="flex-1 min-w-0 bg-[var(--bg-sheet)] border border-[var(--ink-primary)] px-3 py-1.5 text-sm text-[var(--ink-primary)] focus:outline-none"
								/>
								<button
									type="button"
									disabled={isSavingEdit}
									onclick={() => saveEdit(cat)}
									class="px-3 py-1.5 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-semibold cursor-pointer shrink-0"
								>
									{isSavingEdit ? '...' : 'Salvar'}
								</button>
								<button
									type="button"
									onclick={cancelEdit}
									class="px-2.5 py-1.5 border border-[var(--border-hairline)] text-xs font-mono-tech text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0"
								>
									Cancelar
								</button>
							</div>
						{:else}
							<div class="min-w-0">
								<p class="text-sm font-medium text-[var(--ink-primary)] truncate">{cat.name}</p>
								<p class="font-mono-tech text-[10px] text-[var(--ink-muted)] truncate">
									id: {cat.id}
								</p>
							</div>
						{/if}
					</div>

					<div class="flex items-center justify-between sm:justify-end gap-2 shrink-0">
						<span
							class="font-mono-tech text-[11px] px-2 py-1 border border-[var(--border-hairline)] bg-[var(--bg-sheet)] text-[var(--ink-secondary)] tabular-nums"
						>
							{count} {count === 1 ? 'peça' : 'peças'}
						</span>

						<div class="flex items-center gap-1">
							<button
								type="button"
								disabled={idx === 0 || isReordering}
								onclick={() => moveCategory(idx, -1)}
								class="w-7 h-7 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] disabled:opacity-30 disabled:pointer-events-none font-mono-tech text-xs text-[var(--ink-primary)] cursor-pointer"
								aria-label={`Mover ${cat.name} para cima`}
							>
								↑
							</button>
							<button
								type="button"
								disabled={idx === categories.length - 1 || isReordering}
								onclick={() => moveCategory(idx, 1)}
								class="w-7 h-7 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] disabled:opacity-30 disabled:pointer-events-none font-mono-tech text-xs text-[var(--ink-primary)] cursor-pointer"
								aria-label={`Mover ${cat.name} para baixo`}
							>
								↓
							</button>
						</div>

						{#if editingId !== cat.id}
							<button
								type="button"
								onclick={() => startEdit(cat)}
								class="px-2.5 py-1 border border-[var(--border-hairline)] hover:border-[var(--ink-primary)] font-mono-tech text-[11px] text-[var(--ink-primary)] cursor-pointer"
							>
								Renomear
							</button>
						{/if}

						<button
							type="button"
							onclick={() => openDeleteModal(cat)}
							class="px-2.5 py-1 border border-[var(--border-hairline)] hover:border-[#E03E2D] font-mono-tech text-[11px] text-[#E03E2D] cursor-pointer"
						>
							Excluir
						</button>
					</div>
				</div>
			{/each}
		{/if}
	</div>
</div>

{#if deleteTarget}
	{@const attachedCount = productCounts[deleteTarget.id] ?? 0}
	<div class="fixed inset-0 z-[90] bg-[var(--backdrop-bg)]/80 flex items-center justify-center p-4">
		<div class="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-strong)] p-6 space-y-5">
			<div class="space-y-2">
				<p class="font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#E03E2D]">
					Excluir Categoria
				</p>
				<h3 class="text-base font-semibold text-[var(--ink-primary)]">
					Remover "{deleteTarget.name}" do trilho?
				</h3>
				{#if attachedCount > 0}
					<p class="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
						Existem <strong class="text-[var(--ink-primary)]">{attachedCount}</strong> peça(s) nesta categoria.
						Escolha para onde mover essas peças antes de excluir:
					</p>
				{:else}
					<p class="text-xs sm:text-sm text-[var(--ink-secondary)]">
						Nenhuma peça está vinculada a esta categoria no momento.
					</p>
				{/if}
			</div>

			{#if attachedCount > 0}
				<div>
					<label
						for="reassign-cat"
						class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)] mb-1.5"
					>
						Mover peças para
					</label>
					<select
						id="reassign-cat"
						bind:value={reassignTo}
						class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm text-[var(--ink-primary)] focus:outline-none"
					>
						{#each reassignOptions as opt}
							<option value={opt}>{opt}</option>
						{/each}
					</select>
				</div>
			{/if}

			<div class="flex justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
				<button
					type="button"
					disabled={isDeleting}
					onclick={() => (deleteTarget = null)}
					class="px-4 py-2 border border-[var(--border-hairline)] text-xs font-mono-tech text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
				>
					Cancelar
				</button>
				<button
					type="button"
					disabled={isDeleting}
					onclick={confirmDelete}
					class="px-4 py-2 bg-[#E03E2D] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
				>
					{isDeleting ? 'Excluindo...' : 'Confirmar Exclusão'}
				</button>
			</div>
		</div>
	</div>
{/if}
