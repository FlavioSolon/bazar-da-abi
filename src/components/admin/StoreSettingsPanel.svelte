<script lang="ts">
	import { untrack } from 'svelte';
	import { formatCep, formatCents, type PublicStoreSettings } from '../../lib/checkout';

	interface Props {
		settings: PublicStoreSettings;
		onSaved: (next: PublicStoreSettings) => void;
		onNotify: (msg: string, type?: 'success' | 'error') => void;
	}

	let { settings, onSaved, onNotify }: Props = $props();

	let manausOnly = $state(untrack(() => settings.manausOnly));
	let shippingReais = $state(
		untrack(() => (settings.flatShippingManausCents / 100).toFixed(2).replace('.', ','))
	);
	let allowPickup = $state(untrack(() => settings.allowPickup));
	let defaultOriginCep = $state(untrack(() => formatCep(settings.defaultOriginCep)));
	let reservationMinutes = $state(untrack(() => settings.reservationMinutes));
	let saving = $state(false);

	async function handleSave(e: SubmitEvent) {
		e.preventDefault();
		if (saving) return;

		const parsedReais = Number.parseFloat(shippingReais.replace(',', '.'));
		const flatShippingManausCents = Number.isFinite(parsedReais)
			? Math.max(0, Math.round(parsedReais * 100))
			: 1500;

		saving = true;
		try {
			const res = await fetch('/api/admin/settings', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					manausOnly,
					flatShippingManausCents,
					allowPickup,
					defaultOriginCep,
					reservationMinutes
				})
			});
			const data = (await res.json()) as { settings?: PublicStoreSettings; error?: string };
			if (!res.ok || !data.settings) {
				onNotify(data.error || 'Erro ao salvar configuracoes.', 'error');
				return;
			}
			onSaved(data.settings);
			onNotify('Configuracoes operacionais atualizadas.');
		} catch {
			onNotify('Erro de conexao ao salvar configuracoes.', 'error');
		} finally {
			saving = false;
		}
	}
</script>

<form
	onsubmit={handleSave}
	class="bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-6 max-w-3xl"
>
	<div class="border-b border-[var(--border-hairline)] pb-4 flex flex-wrap items-center justify-between gap-3">
		<div>
			<p class="font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[var(--ink-secondary)]">
				Operação de Checkout e Frete
			</p>
			<h2 class="text-lg font-semibold text-[var(--ink-primary)]">
				Regras de Lançamento &amp; Standby
			</h2>
		</div>

		<div class="flex flex-wrap gap-2 font-mono-tech text-[10px] uppercase">
			<span
				class="px-2 py-1 border"
				style="background: var(--status-paid-bg); border-color: var(--status-paid-border); color: var(--status-paid-text);"
			>
				{manausOnly ? 'Somente Manaus: ATIVO' : 'Manaus + Nacional'}
			</span>
			<span
				class="px-2 py-1 border"
				style="background: var(--status-neutral-bg); border-color: var(--status-neutral-border); color: var(--status-neutral-text);"
			>
				Envio Nacional: {settings.nationalShippingEnabled ? 'ATIVO' : 'STANDBY'}
			</span>
			<span
				class="px-2 py-1 border"
				style="background: var(--status-neutral-bg); border-color: var(--status-neutral-border); color: var(--status-neutral-text);"
			>
				Split: {settings.splitEnabled ? 'ATIVO' : 'STANDBY'}
			</span>
		</div>
	</div>

	<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
		<div class="space-y-1.5">
			<label for="st-ship" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
				Frete padrão Manaus (R$)
			</label>
			<input
				id="st-ship"
				type="text"
				bind:value={shippingReais}
				class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] focus:outline-none"
			/>
			<p class="font-mono-tech text-[11px] text-[var(--ink-muted)]">
				Padrão atual: {formatCents(settings.flatShippingManausCents)}
			</p>
		</div>

		<div class="space-y-1.5">
			<label for="st-cep" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
				CEP padrão de origem
			</label>
			<input
				id="st-cep"
				type="text"
				bind:value={defaultOriginCep}
				class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] focus:outline-none"
			/>
		</div>

		<div class="space-y-1.5">
			<label for="st-min" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
				Tempo de reserva no checkout (min)
			</label>
			<input
				id="st-min"
				type="number"
				min="5"
				max="120"
				bind:value={reservationMinutes}
				class="w-full bg-[var(--bg-sheet)] border border-[var(--border-hairline)] focus:border-[var(--ink-primary)] px-3 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] focus:outline-none"
			/>
		</div>
	</div>

	<div class="space-y-3 border-t border-[var(--border-hairline)] pt-4">
		<label class="flex items-start gap-3 cursor-pointer">
			<input type="checkbox" bind:checked={manausOnly} class="mt-1 accent-[var(--ink-primary)]" />
			<span class="text-sm text-[var(--ink-primary)]">
				Modo Lançamento: aceitar compras online apenas em Manaus (AM)
			</span>
		</label>

		<label class="flex items-start gap-3 cursor-pointer">
			<input type="checkbox" bind:checked={allowPickup} class="mt-1 accent-[var(--ink-primary)]" />
			<span class="text-sm text-[var(--ink-primary)]">
				Habilitar opção de retirada presencial em Manaus no checkout
			</span>
		</label>
	</div>

	<div class="pt-4 border-t border-[var(--border-hairline)] flex justify-end">
		<button
			type="submit"
			disabled={saving}
			class="px-6 py-2.5 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-xs font-semibold tracking-tight disabled:opacity-50 cursor-pointer"
		>
			{saving ? 'Salvando...' : 'Salvar Configurações'}
		</button>
	</div>
</form>
