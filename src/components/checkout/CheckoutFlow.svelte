<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import {
		buildOutOfManausWhatsAppUrl,
		formatPrice,
		getDisplayCategory,
		isProductAvailable,
		type Product
	} from '../../lib/catalog';
	import {
		DEFAULT_STORE_SETTINGS,
		formatCents,
		formatCep,
		formatCpf,
		formatPhone,
		isValidBrPhone,
		isValidCep,
		isValidCpf,
		normalizeCep,
		parsePriceCents,
		type PublicStoreSettings,
		type ShippingQuoteResult
	} from '../../lib/checkout';
	import { garimpoItems, removeFromGarimpo } from '../../stores/garimpo';

	interface Props {
		initialItem?: Product | null;
		requestedItemId?: number | null;
		canceledToken?: string | null;
		storeSettings?: PublicStoreSettings;
	}

	let {
		initialItem = null,
		requestedItemId = null,
		canceledToken = null,
		storeSettings = DEFAULT_STORE_SETTINGS
	}: Props = $props();

	let singleMode = $state(untrack(() => requestedItemId !== null));
	let singleItems = $state<Product[]>(untrack(() => (initialItem ? [initialItem] : [])));
	let drawerProducts = $state<Product[]>([]);
	let drawerLoaded = $state(false);

	let items = $derived<Product[]>(singleMode ? singleItems : drawerProducts);
	let productIds = $derived(items.map((p) => p.id));
	let subtotalCents = $derived(
		items.reduce((sum, p) => sum + parsePriceCents(p.price), 0)
	);

	// Customer form state
	let name = $state('');
	let cpf = $state('');
	let email = $state('');
	let phone = $state('');
	let cep = $state('');
	let street = $state('');
	let number = $state('');
	let complement = $state('');
	let district = $state('');
	let city = $state('Manaus');
	let stateUf = $state('AM');
	let acceptedTerms = $state(false);
	let websiteHoneypot = $state('');

	// Shipping quote state
	let quoting = $state(false);
	let quoteResult = $state<ShippingQuoteResult | null>(null);
	let selectedShippingMethod = $state<'manaus_flat' | 'pickup' | 'national_quote'>('manaus_flat');
	let lastQuotedKey = '';

	// Submission & conflict state
	let submitting = $state(false);
	let formError = $state('');
	let conflictIds = $state<number[]>([]);

	let selectedShippingOption = $derived.by(() => {
		if (!quoteResult?.eligible || quoteResult.options.length === 0) return null;
		return (
			quoteResult.options.find((opt) => opt.code === selectedShippingMethod) ||
			quoteResult.options[0]
		);
	});

	let shippingCents = $derived(
		selectedShippingOption
			? selectedShippingOption.amountCents
			: storeSettings.flatShippingManausCents
	);
	let totalCents = $derived(subtotalCents + (quoteResult?.eligible ? shippingCents : 0));

	onMount(() => {
		if (singleMode) return;
		const unsub = garimpoItems.subscribe((list) => {
			drawerProducts = list.map((g) => ({
				id: g.id,
				title: g.title,
				price: g.price,
				image_1: g.image_1,
				buy_link: g.buy_link,
				category: g.category,
				size: g.size ?? null,
				is_visible: true,
				quantity: g.quantity
			}));
			drawerLoaded = true;
		});
		return () => unsub();
	});

	async function runShippingQuote(targetCep: string, targetIds: number[]) {
		const digits = normalizeCep(targetCep);
		if (!isValidCep(digits) || targetIds.length === 0) {
			quoteResult = null;
			return;
		}
		const key = `${digits}:${targetIds.join(',')}`;
		if (key === lastQuotedKey && quoteResult) return;
		lastQuotedKey = key;

		quoting = true;
		formError = '';
		try {
			const res = await fetch('/api/shipping/quote', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ productIds: targetIds, cep: digits })
			});
			const data = (await res.json()) as ShippingQuoteResult;
			quoteResult = data;

			if (data.address) {
				if (data.address.street) street = data.address.street;
				if (data.address.district) district = data.address.district;
				if (data.address.city) city = data.address.city;
				if (data.address.state) stateUf = data.address.state;
			}
			if (data.eligible && data.options.length > 0) {
				if (!data.options.some((opt) => opt.code === selectedShippingMethod)) {
					selectedShippingMethod = data.options[0].code;
				}
			}
			if (data.reason === 'ITEMS_UNAVAILABLE' && data.blockedItems) {
				conflictIds = data.blockedItems.map((b) => b.id);
			}
		} catch {
			quoteResult = {
				eligible: false,
				manausOnly: storeSettings.manausOnly,
				reason: 'INVALID_CEP',
				message: 'Erro de conexao ao consultar o CEP. Tente novamente.',
				address: null,
				options: []
			};
		} finally {
			quoting = false;
		}
	}

	function handleCepInput(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const formatted = formatCep(input.value);
		cep = formatted;
		const digits = normalizeCep(formatted);
		if (digits.length === 8 && productIds.length > 0) {
			void runShippingQuote(digits, productIds);
		} else if (digits.length < 8) {
			quoteResult = null;
			lastQuotedKey = '';
		}
	}

	function handleCpfInput(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		cpf = formatCpf(input.value);
	}

	function handlePhoneInput(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		phone = formatPhone(input.value);
	}

	function removeCheckoutItem(id: number) {
		if (singleMode) {
			singleItems = singleItems.filter((p) => p.id !== id);
		} else {
			removeFromGarimpo(id);
		}
		conflictIds = conflictIds.filter((cid) => cid !== id);
		lastQuotedKey = '';
		const remainingIds = productIds.filter((pid) => pid !== id);
		if (remainingIds.length > 0 && isValidCep(cep)) {
			void runShippingQuote(cep, remainingIds);
		} else {
			quoteResult = null;
		}
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (submitting) return;
		formError = '';

		if (items.length === 0) {
			formError = 'Nenhuma peca selecionada.';
			return;
		}
		if (name.trim().length < 3) {
			formError = 'Informe seu nome completo.';
			return;
		}
		if (!isValidCpf(cpf)) {
			formError = 'Informe um CPF valido.';
			return;
		}
		if (!email.trim() || !email.includes('@')) {
			formError = 'Informe um e-mail valido.';
			return;
		}
		if (!isValidBrPhone(phone)) {
			formError = 'Informe um WhatsApp valido com DDD.';
			return;
		}
		if (!isValidCep(cep)) {
			formError = 'Informe um CEP valido com 8 digitos.';
			return;
		}

		if (!quoteResult || lastQuotedKey !== `${normalizeCep(cep)}:${productIds.join(',')}`) {
			await runShippingQuote(cep, productIds);
		}

		if (!quoteResult?.eligible) {
			formError =
				quoteResult?.message || 'Verifique a elegibilidade de entrega para este CEP antes de continuar.';
			return;
		}
		if (street.trim().length < 2 || district.trim().length < 2 || number.trim().length < 1) {
			formError = 'Preencha rua, numero e bairro para entrega em Manaus.';
			return;
		}
		if (!acceptedTerms) {
			formError = 'Confirme a leitura dos Termos de Uso e Politica de Trocas.';
			return;
		}

		submitting = true;
		try {
			const res = await fetch('/api/checkout', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					productIds,
					customer: {
						name: name.trim(),
						email: email.trim(),
						phone,
						taxId: cpf
					},
					address: {
						cep,
						street: street.trim(),
						number: number.trim(),
						complement: complement.trim(),
						district: district.trim(),
						city: city.trim() || 'Manaus',
						state: stateUf.trim() || 'AM'
					},
					shippingMethod: selectedShippingOption?.code || 'manaus_flat',
					acceptedTerms: true,
					website: websiteHoneypot
				})
			});

			const data = (await res.json()) as {
				checkoutUrl?: string;
				error?: string;
				unavailableIds?: number[];
			};

			if (res.status === 409) {
				conflictIds = Array.isArray(data.unavailableIds) ? data.unavailableIds : [];
				formError =
					data.error ||
					'Uma ou mais pecas ficaram indisponiveis enquanto voce preenchia o pedido.';
				return;
			}

			if (!res.ok || !data.checkoutUrl) {
				formError = data.error || 'Nao foi possivel iniciar o pagamento. Tente novamente.';
				return;
			}

			if (!singleMode) {
				for (const pid of productIds) {
					removeFromGarimpo(pid);
				}
			}

			window.location.href = data.checkoutUrl;
		} catch {
			formError = 'Erro de conexao ao criar o checkout. Tente novamente.';
		} finally {
			submitting = false;
		}
	}

	let fallbackWhatsAppUrl = $derived(
		buildOutOfManausWhatsAppUrl(
			items.map((p) => p.title),
			cep
		)
	);
</script>

<div class="max-w-[1440px] mx-auto px-4 sm:px-8 pt-6 sm:pt-10 pb-16 w-full">
	<nav class="mb-6 pb-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
		<div class="flex items-center gap-2 font-mono-tech text-xs text-[var(--ink-secondary)]">
			<a href="/" class="hover:text-[var(--ink-primary)] transition-colors">Acervo</a>
			<span>/</span>
			<span class="text-[var(--ink-primary)]">Checkout</span>
		</div>
		<a
			href="/"
			class="font-mono-tech text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
		>
			← Continuar garimpando
		</a>
	</nav>

	{#if canceledToken}
		<div
			class="mb-6 p-4 border text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
			style="background: var(--status-pending-bg); border-color: var(--status-pending-border); color: var(--status-pending-text);"
		>
			<div>
				<p class="font-semibold">Pagamento não concluído na AbacatePay.</p>
				<p class="opacity-90 mt-0.5">
					Se o pedido ainda estiver dentro do prazo de reserva, você pode retomar o pagamento ou revisar seus itens.
				</p>
			</div>
			<a
				href={`/pedido/${encodeURIComponent(canceledToken)}`}
				class="shrink-0 font-mono-tech text-xs px-3 py-2 border border-current hover:opacity-80 transition-opacity"
			>
				Ver status do pedido ↗
			</a>
		</div>
	{/if}

	{#if !singleMode && !drawerLoaded}
		<div class="py-20 text-center font-mono-tech text-xs text-[var(--ink-secondary)]">
			Carregando peças selecionadas...
		</div>
	{:else if items.length === 0}
		<div class="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 sm:p-16 text-center max-w-xl mx-auto my-8 space-y-4">
			<p class="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
				00. Checkout vazio
			</p>
			<h1 class="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
				{requestedItemId !== null
					? 'Esta peça não está mais disponível'
					: 'Nenhuma peça na Lista de Garimpo'}
			</h1>
			<p class="text-sm text-[var(--ink-secondary)] leading-relaxed">
				Escolha uma peça disponível no acervo ou monte sua Lista de Garimpo para finalizar a compra.
			</p>
			<div class="pt-2">
				<a
					href="/"
					class="inline-flex items-center px-6 py-3 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-xs font-semibold tracking-tight transition-colors"
				>
					Explorar Acervo →
				</a>
			</div>
		</div>
	{:else}
		<div class="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
			<!-- Left 60% (7 cols): Form -->
			<form onsubmit={handleSubmit} class="lg:col-span-7 space-y-8" novalidate>
				<div class="border-b border-[var(--border-hairline)] pb-4">
					<p class="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[var(--ink-secondary)] mb-1">
						Checkout rápido sem senha · Reserva de {storeSettings.reservationMinutes} minutos
					</p>
					<h1 class="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[var(--ink-primary)]">
						Finalizar Compra
					</h1>
				</div>

				<!-- Honeypot anti-bot -->
				<div class="sr-only" aria-hidden="true">
					<label for="co-website">Website</label>
					<input id="co-website" type="text" tabindex="-1" autocomplete="off" bind:value={websiteHoneypot} />
				</div>

				<!-- Customer identification -->
				<section class="space-y-4">
					<h2 class="font-mono-tech text-xs uppercase tracking-[0.12em] text-[var(--ink-secondary)] border-b border-[var(--border-hairline)] pb-2">
						01. Dados do comprador
					</h2>

					<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
						<div class="sm:col-span-2 space-y-1.5">
							<label for="co-name" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
								Nome completo *
							</label>
							<input
								id="co-name"
								type="text"
								required
								autocomplete="name"
								bind:value={name}
								placeholder="Ex: Maria Silva"
								class="w-full bg-[var(--bg-sheet)] border border-[var(--border-strong)] focus:border-[var(--ink-primary)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
							/>
						</div>

						<div class="space-y-1.5">
							<label for="co-cpf" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
								CPF *
							</label>
							<input
								id="co-cpf"
								type="text"
								inputmode="numeric"
								required
								value={cpf}
								oninput={handleCpfInput}
								placeholder="000.000.000-00"
								class="w-full bg-[var(--bg-sheet)] border border-[var(--border-strong)] focus:border-[var(--ink-primary)] px-3.5 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
							/>
						</div>

						<div class="space-y-1.5">
							<label for="co-phone" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
								WhatsApp *
							</label>
							<input
								id="co-phone"
								type="tel"
								inputmode="tel"
								required
								autocomplete="tel"
								value={phone}
								oninput={handlePhoneInput}
								placeholder="(92) 99999-9999"
								class="w-full bg-[var(--bg-sheet)] border border-[var(--border-strong)] focus:border-[var(--ink-primary)] px-3.5 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
							/>
						</div>

						<div class="sm:col-span-2 space-y-1.5">
							<label for="co-email" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
								E-mail *
							</label>
							<input
								id="co-email"
								type="email"
								required
								autocomplete="email"
								bind:value={email}
								placeholder="voce@email.com"
								class="w-full bg-[var(--bg-sheet)] border border-[var(--border-strong)] focus:border-[var(--ink-primary)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
							/>
						</div>
					</div>
				</section>

				<!-- Address & CEP Shipping Quote -->
				<section class="space-y-4">
					<div class="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
						<h2 class="font-mono-tech text-xs uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
							02. Endereço e entrega
						</h2>
						{#if storeSettings.manausOnly}
							<span class="font-mono-tech text-[11px] text-[var(--ink-muted)]">
								Lançamento exclusivo Manaus (AM) · {formatCents(storeSettings.flatShippingManausCents)}
							</span>
						{/if}
					</div>

					<div class="grid grid-cols-1 sm:grid-cols-12 gap-4">
						<div class="sm:col-span-5 space-y-1.5">
							<label for="co-cep" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
								CEP *
							</label>
							<div class="flex gap-2">
								<input
									id="co-cep"
									type="text"
									inputmode="numeric"
									required
									autocomplete="postal-code"
									value={cep}
									oninput={handleCepInput}
									placeholder="69005-010"
									class="w-full bg-[var(--bg-sheet)] border border-[var(--border-strong)] focus:border-[var(--ink-primary)] px-3.5 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
								/>
								<button
									type="button"
									disabled={quoting || !isValidCep(cep)}
									onclick={() => runShippingQuote(cep, productIds)}
									class="px-3 py-2 border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--ink-primary)] disabled:opacity-40 font-mono-tech text-xs shrink-0 cursor-pointer"
								>
									{quoting ? '...' : 'Calcular'}
								</button>
							</div>
						</div>

						<div class="sm:col-span-4 space-y-1.5">
							<label for="co-city" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
								Cidade
							</label>
							<input
								id="co-city"
								type="text"
								bind:value={city}
								readonly
								class="w-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm text-[var(--ink-secondary)] focus:outline-none"
							/>
						</div>

						<div class="sm:col-span-3 space-y-1.5">
							<label for="co-uf" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
								UF
							</label>
							<input
								id="co-uf"
								type="text"
								bind:value={stateUf}
								readonly
								class="w-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm font-mono-tech text-[var(--ink-secondary)] focus:outline-none"
							/>
						</div>

						{#if quoteResult && !quoteResult.eligible}
							<div
								class="sm:col-span-12 p-4 border space-y-3 text-xs sm:text-sm"
								style="background: var(--status-error-bg); border-color: var(--status-error-border); color: var(--status-error-text);"
							>
								<p class="font-medium leading-relaxed">{quoteResult.message}</p>
								{#if quoteResult.whatsappUrl || quoteResult.reason === 'OUT_OF_MANAUS_LAUNCH'}
									<a
										href={quoteResult.whatsappUrl || fallbackWhatsAppUrl}
										target="_blank"
										rel="noopener noreferrer"
										class="inline-flex items-center px-4 py-2 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] text-xs font-semibold tracking-tight transition-colors"
									>
										Consultar envio pelo WhatsApp ↗
									</a>
								{/if}
							</div>
						{/if}

						{#if quoteResult?.eligible && quoteResult.options.length > 0}
							<div class="sm:col-span-12 space-y-2">
								<span class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
									Opção de entrega
								</span>
								<div class="space-y-2">
									{#each quoteResult.options as opt}
										<label
											class="flex items-start justify-between gap-4 p-3.5 border cursor-pointer transition-colors {selectedShippingMethod ===
											opt.code
												? 'border-[var(--ink-primary)] bg-[var(--bg-surface)]'
												: 'border-[var(--border-hairline)] bg-[var(--bg-sheet)]'}"
										>
											<div class="flex items-start gap-3">
												<input
													type="radio"
													name="shippingMethod"
													value={opt.code}
													checked={selectedShippingMethod === opt.code}
													onchange={() => (selectedShippingMethod = opt.code)}
													class="mt-1 accent-[var(--ink-primary)]"
												/>
												<div>
													<p class="text-sm font-medium text-[var(--ink-primary)]">{opt.label}</p>
													<p class="text-xs text-[var(--ink-secondary)] mt-0.5">{opt.estimatedLabel}</p>
												</div>
											</div>
											<span class="font-mono-tech text-sm font-semibold text-[var(--ink-primary)] tabular-nums shrink-0">
												{opt.amountCents === 0 ? 'Grátis' : formatCents(opt.amountCents)}
											</span>
										</label>
									{/each}
								</div>
							</div>
						{/if}

						<div class="sm:col-span-9 space-y-1.5">
							<label for="co-street" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
								Rua / Avenida *
							</label>
							<input
								id="co-street"
								type="text"
								required
								autocomplete="address-line1"
								bind:value={street}
								placeholder="Nome da rua"
								class="w-full bg-[var(--bg-sheet)] border border-[var(--border-strong)] focus:border-[var(--ink-primary)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
							/>
						</div>

						<div class="sm:col-span-3 space-y-1.5">
							<label for="co-number" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
								Número *
							</label>
							<input
								id="co-number"
								type="text"
								required
								bind:value={number}
								placeholder="123"
								class="w-full bg-[var(--bg-sheet)] border border-[var(--border-strong)] focus:border-[var(--ink-primary)] px-3.5 py-2.5 text-sm font-mono-tech text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
							/>
						</div>

						<div class="sm:col-span-6 space-y-1.5">
							<label for="co-district" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
								Bairro *
							</label>
							<input
								id="co-district"
								type="text"
								required
								bind:value={district}
								placeholder="Ex: Adrianopolis"
								class="w-full bg-[var(--bg-sheet)] border border-[var(--border-strong)] focus:border-[var(--ink-primary)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
							/>
						</div>

						<div class="sm:col-span-6 space-y-1.5">
							<label for="co-comp" class="block font-mono-tech text-[11px] uppercase tracking-[0.1em] text-[var(--ink-secondary)]">
								Complemento / Ponto de referencia
							</label>
							<input
								id="co-comp"
								type="text"
								autocomplete="address-line2"
								bind:value={complement}
								placeholder="Apto, bloco, referencia..."
								class="w-full bg-[var(--bg-sheet)] border border-[var(--border-strong)] focus:border-[var(--ink-primary)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] placeholder-[var(--ink-muted)] focus:outline-none"
							/>
						</div>
					</div>
				</section>

				<!-- Terms & Submit -->
				<section class="space-y-4 pt-2 border-t border-[var(--border-hairline)]">
					<label class="flex items-start gap-3 cursor-pointer">
						<input
							type="checkbox"
							bind:checked={acceptedTerms}
							class="mt-1 accent-[var(--ink-primary)]"
						/>
						<span class="text-xs sm:text-sm text-[var(--ink-body)] leading-relaxed">
							Li e concordo com os
							<a href="/termos" target="_blank" class="underline underline-offset-4 text-[var(--ink-primary)]">Termos de Uso</a>,
							<a href="/privacidade" target="_blank" class="underline underline-offset-4 text-[var(--ink-primary)]">Política de Privacidade</a>
							e
							<a href="/trocas" target="_blank" class="underline underline-offset-4 text-[var(--ink-primary)]">Política de Trocas</a>.
						</span>
					</label>

					{#if formError}
						<div
							class="p-3.5 border text-xs sm:text-sm"
							style="background: var(--status-error-bg); border-color: var(--status-error-border); color: var(--status-error-text);"
						>
							{formError}
						</div>
					{/if}

					<button
						type="submit"
						disabled={submitting || quoting || (quoteResult !== null && !quoteResult.eligible)}
						class="w-full py-4 px-6 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-45 text-sm font-semibold tracking-tight transition-colors cursor-pointer"
					>
						{submitting
							? 'Reservando peças e gerando pagamento...'
							: 'Ir para pagamento na AbacatePay ↗'}
					</button>

					<p class="font-mono-tech text-[11px] text-[var(--ink-muted)] leading-relaxed">
						Ao confirmar, suas peças ficam reservadas exclusivamente para você por {storeSettings.reservationMinutes} minutos enquanto o pagamento via Pix ou Cartão é concluído na AbacatePay.
					</p>
				</section>
			</form>

			<!-- Right 40% (5 cols): Sticky Order Summary -->
			<aside class="lg:col-span-5 lg:sticky lg:top-24 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
				<div class="flex items-baseline justify-between border-b border-[var(--border-hairline)] pb-3">
					<h2 class="font-mono-tech text-xs uppercase tracking-[0.12em] text-[var(--ink-primary)]">
						Resumo do garimpo ({items.length})
					</h2>
					<span class="font-mono-tech text-[11px] text-[var(--ink-muted)]">Peça única</span>
				</div>

				<div class="divide-y divide-[var(--border-hairline)]">
					{#each items as item (item.id)}
						{@const hasConflict = conflictIds.includes(item.id) || !isProductAvailable(item)}
						<div class="py-3.5 flex gap-3.5 items-start {hasConflict ? 'opacity-90' : ''}">
							{#if item.image_1}
								<img
									src={item.image_1}
									alt={item.title}
									class="w-14 h-[70px] object-cover border border-[var(--border-hairline)] bg-[var(--bg-sheet)] shrink-0"
								/>
							{/if}
							<div class="flex-1 min-w-0 space-y-1">
								<p class="text-sm font-medium text-[var(--ink-primary)] leading-snug">{item.title}</p>
								<p class="font-mono-tech text-[11px] text-[var(--ink-secondary)]">
									{getDisplayCategory(item.category)}{item.size ? ` · Tam. ${item.size}` : ''}
								</p>
								{#if hasConflict}
									<p
										class="inline-block px-2 py-0.5 border font-mono-tech text-[10px] uppercase mt-1"
										style="background: var(--status-error-bg); border-color: var(--status-error-border); color: var(--status-error-text);"
									>
										Indisponível — remova para continuar
									</p>
								{/if}
							</div>
							<div class="text-right shrink-0 space-y-1.5">
								<p class="font-mono-tech text-xs sm:text-sm text-[var(--ink-primary)] tabular-nums">
									{formatPrice(item.price)}
								</p>
								<button
									type="button"
									onclick={() => removeCheckoutItem(item.id)}
									class="font-mono-tech text-[11px] text-[var(--ink-muted)] hover:text-[#E03E2D] underline underline-offset-4 cursor-pointer"
								>
									Remover
								</button>
							</div>
						</div>
					{/each}
				</div>

				<div class="border-t border-[var(--border-hairline)] pt-4 space-y-2.5 text-sm">
					<div class="flex justify-between font-mono-tech text-xs text-[var(--ink-secondary)]">
						<span>Subtotal</span>
						<span class="tabular-nums text-[var(--ink-primary)]">{formatCents(subtotalCents)}</span>
					</div>
					<div class="flex justify-between font-mono-tech text-xs text-[var(--ink-secondary)]">
						<span>Entrega ({quoteResult?.eligible ? selectedShippingOption?.label : 'Informe o CEP'})</span>
						<span class="tabular-nums text-[var(--ink-primary)]">
							{quoteResult?.eligible ? formatCents(shippingCents) : '—'}
						</span>
					</div>
					<div class="flex justify-between items-baseline pt-3 border-t border-[var(--border-hairline)]">
						<span class="font-mono-tech text-xs uppercase tracking-[0.1em] text-[var(--ink-primary)]">
							Total
						</span>
						<span class="font-mono-tech text-xl font-semibold text-[var(--ink-primary)] tabular-nums">
							{formatCents(totalCents)}
						</span>
					</div>
				</div>
			</aside>
		</div>
	{/if}
</div>
