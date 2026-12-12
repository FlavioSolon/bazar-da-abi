import type { Product } from './catalog';
import {
	BRAND_CHANNELS,
	getDisplayCategory,
	getOriginLabel,
	getProductImages,
	isProductAvailable,
	normalizeCategoryKey,
	parsePrice
} from './catalog';

export const DEFAULT_SITE_URL = 'https://agaragem.online';

export interface FaqItem {
	question: string;
	answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
	{
		question: 'Como comprar ou reservar uma peça na A Garagem?',
		answer:
			'Escolha uma peça no acervo e clique em Reservar no WhatsApp para falar diretamente com a curadoria, sem checkout de pagamento ou intermediários. Se quiser levar mais de um item, adicione as peças à Lista de Garimpo e envie toda a seleção em uma única mensagem.'
	},
	{
		question: 'As peças do bazar são únicas?',
		answer:
			'Sim. A maior parte do acervo da A Garagem é formada por garimpos únicos de moda circular, peças vintage e itens novos selecionados em estoque reduzido. Quando uma peça é vendida ou reservada, ela passa para indisponível no catálogo.'
	},
	{
		question: 'Onde fica A Garagem e como funciona a entrega ou retirada em Manaus?',
		answer:
			'A Garagem atua em Manaus, no Amazonas, unindo loja física de garagem (com localização disponível no Google Maps) e acervo online. Após confirmar a disponibilidade pelo WhatsApp, combinamos diretamente a retirada presencial em Manaus ou o envio para o seu endereço.'
	},
	{
		question: 'Como acompanhar novidades e valores especiais da A Garagem?',
		answer:
			'O catálogo online é atualizado conforme novas peças entram no acervo físico, com ordem curatorial visível na página inicial. Você pode escolher entre o Grupo de Valores Especiais (com interação no WhatsApp) ou o Canal de Novidades no WhatsApp (para quem prefere receber apenas os avisos diretos), além do Instagram @agaragem_online.'
	}
];

export function getSiteUrl(astroSite?: URL): string {
	const envUrl =
		(typeof process !== 'undefined' && process.env?.PUBLIC_SITE_URL) ||
		(typeof import.meta !== 'undefined' && import.meta.env?.PUBLIC_SITE_URL) ||
		'';
	const raw = envUrl || astroSite?.origin || DEFAULT_SITE_URL;
	return raw.replace(/\/$/, '');
}

export function toAbsoluteUrl(pathOrUrl: string, siteUrl: string): string {
	if (!pathOrUrl) return `${siteUrl}/brand/og-cover.png`;
	if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
	return `${siteUrl}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
}

export function inferItemConditionSchema(product: Product): string {
	const key = normalizeCategoryKey(product.category);
	if (key === 'pecas novas' || key === 'calcados novos') {
		return 'https://schema.org/NewCondition';
	}
	return 'https://schema.org/UsedCondition';
}

export function inferItemConditionLabel(product: Product): string {
	const key = normalizeCategoryKey(product.category);
	if (key === 'pecas novas' || key === 'calcados novos') {
		return 'Peça nova';
	}
	return 'Garimpo / Bazar';
}

export function buildProductAlt(product: Product, suffix?: string): string {
	const parts = [
		product.title,
		getDisplayCategory(product.category),
		product.size ? `Tam. ${product.size}` : null,
		product.color || null,
		'A Garagem Manaus',
		suffix || null
	].filter(Boolean);
	return parts.join(' — ');
}

export function buildOrganizationNode(siteUrl: string) {
	return {
		'@type': ['Organization', 'ClothingStore', 'LocalBusiness'],
		'@id': `${siteUrl}/#organization`,
		name: 'A Garagem — Loja & Bazar',
		alternateName: 'A Garagem',
		url: siteUrl,
		logo: {
			'@type': 'ImageObject',
			url: `${siteUrl}/brand/logo-agaragem.png`
		},
		image: `${siteUrl}/brand/og-cover.png`,
		description:
			'Loja e bazar independente em Manaus, Amazonas, com curadoria de peças únicas, moda circular e atendimento direto pelo WhatsApp.',
		address: {
			'@type': 'PostalAddress',
			addressLocality: 'Manaus',
			addressRegion: 'AM',
			addressCountry: 'BR'
		},
		areaServed: 'Manaus, Amazonas',
		hasMap: BRAND_CHANNELS.mapsLocation,
		priceRange: '$',
		knowsAbout: ['Moda circular', 'Bazar em Manaus', 'Peças únicas', 'Brechó curado', 'Roupas e calçados'],
		contactPoint: {
			'@type': 'ContactPoint',
			contactType: 'customer service',
			availableLanguage: 'Portuguese',
			areaServed: 'BR',
			url: BRAND_CHANNELS.whatsappSupport
		},
		sameAs: [BRAND_CHANNELS.instagram, BRAND_CHANNELS.whatsappChannel, BRAND_CHANNELS.whatsappGroup]
	};
}

export function buildWebSiteNode(siteUrl: string) {
	return {
		'@type': 'WebSite',
		'@id': `${siteUrl}/#website`,
		url: siteUrl,
		name: 'A Garagem — Loja & Bazar',
		inLanguage: 'pt-BR',
		publisher: { '@id': `${siteUrl}/#organization` },
		potentialAction: {
			'@type': 'SearchAction',
			target: {
				'@type': 'EntryPoint',
				urlTemplate: `${siteUrl}/?q={search_term_string}`
			},
			'query-input': 'required name=search_term_string'
		}
	};
}

export function buildFaqNode(siteUrl: string, pagePath: string) {
	return {
		'@type': 'FAQPage',
		'@id': `${siteUrl}${pagePath}#faq`,
		mainEntity: FAQ_ITEMS.map((item) => ({
			'@type': 'Question',
			name: item.question,
			acceptedAnswer: {
				'@type': 'Answer',
				text: item.answer
			}
		}))
	};
}

export function buildHomeJsonLd(siteUrl: string, products: Product[]) {
	const activeProducts = products.filter((p) => isProductAvailable(p));
	return {
		'@context': 'https://schema.org',
		'@graph': [
			buildOrganizationNode(siteUrl),
			buildWebSiteNode(siteUrl),
			{
				'@type': 'CollectionPage',
				'@id': `${siteUrl}/#webpage`,
				url: `${siteUrl}/`,
				name: 'A Garagem — Loja & Bazar de Peças Únicas em Manaus',
				description:
					'Acervo curado de peças únicas garimpadas em Manaus, Amazonas. Moda circular, roupas, calçados e achados com reserva direta no WhatsApp.',
				isPartOf: { '@id': `${siteUrl}/#website` },
				about: { '@id': `${siteUrl}/#organization` },
				inLanguage: 'pt-BR',
				mainEntity: {
					'@type': 'ItemList',
					numberOfItems: activeProducts.length,
					itemListElement: activeProducts.slice(0, 60).map((p, idx) => ({
						'@type': 'ListItem',
						position: idx + 1,
						url: `${siteUrl}/peca/${p.id}`,
						name: p.title
					}))
				}
			},
			buildFaqNode(siteUrl, '/')
		]
	};
}

export function buildProductJsonLd(siteUrl: string, product: Product, productUrl: string) {
	const images = getProductImages(product).map((img) => toAbsoluteUrl(img, siteUrl));
	const priceNumber = parsePrice(product.price);
	const available = isProductAvailable(product);
	const category = getDisplayCategory(product.category);

	return {
		'@context': 'https://schema.org',
		'@graph': [
			buildOrganizationNode(siteUrl),
			buildWebSiteNode(siteUrl),
			{
				'@type': 'Product',
				'@id': `${productUrl}#product`,
				name: product.title,
				description:
					product.description ||
					`${product.title} — ${category}${product.size ? `, tamanho ${product.size}` : ''}. Peça selecionada no acervo A Garagem em ${getOriginLabel(product.origin_zip)}.`,
				image: images.length > 0 ? images : [`${siteUrl}/brand/og-cover.png`],
				sku: `GARAGEM-${product.id}`,
				category,
				itemCondition: inferItemConditionSchema(product),
				color: product.color || undefined,
				size: product.size || undefined,
				brand: {
					'@type': 'Brand',
					name: 'A Garagem'
				},
				offers: {
					'@type': 'Offer',
					url: productUrl,
					priceCurrency: 'BRL',
					price: priceNumber > 0 ? priceNumber.toFixed(2) : '0.00',
					availability: available
						? 'https://schema.org/InStock'
						: 'https://schema.org/OutOfStock',
					itemCondition: inferItemConditionSchema(product),
					areaServed: {
						'@type': 'City',
						name: 'Manaus'
					},
					hasMerchantReturnPolicy: {
						'@type': 'MerchantReturnPolicy',
						applicableCountry: 'BR',
						returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
						merchantReturnDays: 7,
						returnMethod: 'https://schema.org/ReturnInStore'
					},
					seller: { '@id': `${siteUrl}/#organization` }
				}
			},
			{
				'@type': 'BreadcrumbList',
				'@id': `${productUrl}#breadcrumb`,
				itemListElement: [
					{
						'@type': 'ListItem',
						position: 1,
						name: 'Acervo',
						item: `${siteUrl}/`
					},
					{
						'@type': 'ListItem',
						position: 2,
						name: category,
						item: `${siteUrl}/?categoria=${encodeURIComponent(category)}`
					},
					{
						'@type': 'ListItem',
						position: 3,
						name: product.title,
						item: productUrl
					}
				]
			}
		]
	};
}

export function buildSobreJsonLd(siteUrl: string) {
	const pageUrl = `${siteUrl}/sobre`;
	return {
		'@context': 'https://schema.org',
		'@graph': [
			buildOrganizationNode(siteUrl),
			buildWebSiteNode(siteUrl),
			{
				'@type': 'AboutPage',
				'@id': `${pageUrl}#webpage`,
				url: pageUrl,
				name: 'Sobre — A Garagem | Loja & Bazar em Manaus',
				description:
					'História e funcionamento da A Garagem em Manaus, Amazonas: venda de garagem real, moda circular e garimpos com propósito missionário.',
				isPartOf: { '@id': `${siteUrl}/#website` },
				about: { '@id': `${siteUrl}/#organization` },
				inLanguage: 'pt-BR'
			},
			{
				'@type': 'BreadcrumbList',
				'@id': `${pageUrl}#breadcrumb`,
				itemListElement: [
					{
						'@type': 'ListItem',
						position: 1,
						name: 'Acervo',
						item: `${siteUrl}/`
					},
					{
						'@type': 'ListItem',
						position: 2,
						name: 'Sobre',
						item: pageUrl
					}
				]
			},
			buildFaqNode(siteUrl, '/sobre')
		]
	};
}
