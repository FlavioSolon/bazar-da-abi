import { buildOutOfManausWhatsAppUrl, isProductAvailable, type Product } from '../catalog';
import {
	isManausCepRange,
	isManausLocation,
	isValidCep,
	normalizeCep,
	type ResolvedCepAddress,
	type ShippingOption,
	type ShippingQuoteResult,
	type StoreSettings
} from '../checkout';
import { getProductsByIds } from './products';
import { getStoreSettings } from './storeSettings';

export interface ShippingQuoteContext {
	products: Product[];
	destinationCep: string;
	address: ResolvedCepAddress;
	settings: StoreSettings;
}

export interface ShippingProvider {
	readonly id: string;
	quote(ctx: ShippingQuoteContext): Promise<ShippingQuoteResult>;
}

function getEffectiveOriginCep(product: Product, defaultOriginCep: string): string {
	const candidate = normalizeCep(product.origin_cep || product.origin_zip);
	return isValidCep(candidate) ? candidate : defaultOriginCep;
}

function isProductLocalEnabled(product: Product): boolean {
	return product.allow_local_delivery !== false;
}

function isProductNationalEnabled(product: Product): boolean {
	return product.allow_national_shipping === true;
}

export async function lookupViaCep(rawCep: string): Promise<ResolvedCepAddress | null> {
	const cep = normalizeCep(rawCep);
	if (!isValidCep(cep)) return null;

	try {
		const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
			headers: { Accept: 'application/json' },
			signal: AbortSignal.timeout(3500)
		});
		if (res.ok) {
			const data = (await res.json()) as {
				erro?: boolean;
				cep?: string;
				logradouro?: string;
				bairro?: string;
				localidade?: string;
				uf?: string;
			};
			if (data && !data.erro && data.localidade && data.uf) {
				return {
					cep,
					street: (data.logradouro || '').trim(),
					district: (data.bairro || '').trim(),
					city: data.localidade.trim(),
					state: data.uf.trim().toUpperCase(),
					source: 'viacep'
				};
			}
		}
	} catch {
		// ViaCEP fallback below when external lookup times out
	}

	if (isManausCepRange(cep)) {
		return {
			cep,
			street: '',
			district: '',
			city: 'Manaus',
			state: 'AM',
			source: 'cep_range_fallback'
		};
	}

	return null;
}

export class ManausLaunchShippingProvider implements ShippingProvider {
	readonly id = 'manaus_launch';

	async quote(ctx: ShippingQuoteContext): Promise<ShippingQuoteResult> {
		const { products, destinationCep, address, settings } = ctx;
		const destIsManaus = isManausLocation(address.city, address.state, destinationCep);

		if (!destIsManaus) {
			return {
				eligible: false,
				manausOnly: true,
				reason: 'OUT_OF_MANAUS_LAUNCH',
				message:
					'No lançamento, as entregas são feitas apenas em Manaus (AM). Para envios a outros estados, fale conosco pelo WhatsApp.',
				whatsappUrl: buildOutOfManausWhatsAppUrl(
					products.map((p) => p.title),
					destinationCep
				),
				address,
				options: []
			};
		}

		const blockedLocal = products.filter(
			(p) => !isProductLocalEnabled(p) || !isManausCepRange(getEffectiveOriginCep(p, settings.defaultOriginCep))
		);

		if (blockedLocal.length > 0) {
			return {
				eligible: false,
				manausOnly: true,
				reason: 'PRODUCT_LOCAL_DISABLED',
				message: `Algumas pecas selecionadas nao estao habilitadas para entrega local em Manaus: ${blockedLocal.map((p) => p.title).join(', ')}.`,
				blockedItems: blockedLocal.map((p) => ({ id: p.id, title: p.title })),
				address,
				options: []
			};
		}

		const options: ShippingOption[] = [
			{
				code: 'manaus_flat',
				label: 'Entrega padrão Manaus',
				amountCents: settings.flatShippingManausCents,
				estimatedLabel: 'Entrega local em Manaus — combinada após confirmação do pagamento'
			}
		];

		if (settings.allowPickup) {
			options.push({
				code: 'pickup',
				label: 'Retirada em Manaus',
				amountCents: 0,
				estimatedLabel: 'Combinada pelo WhatsApp apos confirmacao do pagamento'
			});
		}

		return {
			eligible: true,
			manausOnly: true,
			address,
			options
		};
	}
}

/**
 * STANDBY PROVIDER — Ready to plug Melhor Envio / SuperFrete / Correios when national_shipping_enabled becomes true.
 */
export class NationalCarrierProvider implements ShippingProvider {
	readonly id = 'national_carrier_standby';

	async quote(ctx: ShippingQuoteContext): Promise<ShippingQuoteResult> {
		const { products, destinationCep, address, settings } = ctx;
		const destIsManaus = isManausLocation(address.city, address.state, destinationCep);

		if (destIsManaus) {
			const blockedLocal = products.filter((p) => !isProductLocalEnabled(p));
			if (blockedLocal.length > 0) {
				return {
					eligible: false,
					manausOnly: false,
					reason: 'PRODUCT_LOCAL_DISABLED',
					message: `Peca(s) sem entrega local habilitada: ${blockedLocal.map((p) => p.title).join(', ')}.`,
					blockedItems: blockedLocal.map((p) => ({ id: p.id, title: p.title })),
					address,
					options: []
				};
			}

			const options: ShippingOption[] = [
				{
					code: 'manaus_flat',
					label: 'Entrega padrao Manaus',
					amountCents: settings.flatShippingManausCents,
					estimatedLabel: 'Entrega local em Manaus — combinada apos confirmacao do pagamento'
				}
			];

			if (settings.allowPickup) {
				options.push({
					code: 'pickup',
					label: 'Retirada em Manaus',
					amountCents: 0,
					estimatedLabel: 'Combinada pelo WhatsApp apos confirmacao do pagamento'
				});
			}

			return {
				eligible: true,
				manausOnly: false,
				address,
				options
			};
		}

		const blockedNational = products.filter((p) => !isProductNationalEnabled(p));
		if (blockedNational.length > 0) {
			return {
				eligible: false,
				manausOnly: false,
				reason: 'PRODUCT_NATIONAL_DISABLED',
				message: `Esta(s) peca(s) permite(m) apenas entrega local: ${blockedNational.map((p) => p.title).join(', ')}.`,
				blockedItems: blockedNational.map((p) => ({ id: p.id, title: p.title })),
				whatsappUrl: buildOutOfManausWhatsAppUrl(
					products.map((p) => p.title),
					destinationCep
				),
				address,
				options: []
			};
		}

		return {
			eligible: false,
			manausOnly: false,
			reason: 'NATIONAL_CARRIER_UNCONFIGURED',
			message:
				'Cotação automática interestadual aguardando ativação de transportadora. Fale conosco pelo WhatsApp para calcular o envio.',
			whatsappUrl: buildOutOfManausWhatsAppUrl(
				products.map((p) => p.title),
				destinationCep
			),
			address,
			options: []
		};
	}
}

export async function quoteShipping(params: {
	productIds: number[];
	destinationCep: string;
}): Promise<ShippingQuoteResult> {
	const settings = await getStoreSettings();
	const cep = normalizeCep(params.destinationCep);

	if (!isValidCep(cep)) {
		return {
			eligible: false,
			manausOnly: settings.manausOnly,
			reason: 'INVALID_CEP',
			message: 'Informe um CEP valido com 8 digitos.',
			address: null,
			options: []
		};
	}

	const uniqueIds = Array.from(
		new Set(params.productIds.filter((id) => Number.isInteger(id) && id > 0))
	);
	if (uniqueIds.length === 0) {
		return {
			eligible: false,
			manausOnly: settings.manausOnly,
			reason: 'EMPTY_ITEMS',
			message: 'Nenhuma peca selecionada para calcular entrega.',
			address: null,
			options: []
		};
	}

	const [address, products] = await Promise.all([lookupViaCep(cep), getProductsByIds(uniqueIds)]);

	if (!address) {
		return {
			eligible: false,
			manausOnly: settings.manausOnly,
			reason: 'INVALID_CEP',
			message: 'CEP nao encontrado. Verifique os digitos informados.',
			address: null,
			options: []
		};
	}

	const nowMs = Date.now();
	const foundIds = new Set(products.map((p) => p.id));
	const missingIds = uniqueIds.filter((id) => !foundIds.has(id));
	const unavailable = products.filter((p) => !isProductAvailable(p, nowMs));

	if (missingIds.length > 0 || unavailable.length > 0) {
		return {
			eligible: false,
			manausOnly: settings.manausOnly,
			reason: 'ITEMS_UNAVAILABLE',
			message:
				unavailable.length > 0
					? `Peca(s) indisponivel(is) ou reservada(s) no momento: ${unavailable.map((p) => p.title).join(', ')}.`
					: 'Uma ou mais pecas nao foram encontradas no acervo.',
			blockedItems: unavailable.map((p) => ({ id: p.id, title: p.title })),
			address,
			options: []
		};
	}

	const provider: ShippingProvider =
		!settings.manausOnly && settings.nationalShippingEnabled
			? new NationalCarrierProvider()
			: new ManausLaunchShippingProvider();

	return provider.quote({
		products,
		destinationCep: cep,
		address,
		settings
	});
}
