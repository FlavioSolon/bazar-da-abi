import type { Product } from './catalog';
import {
	BRAND_CHANNELS,
	STORE_LEGAL_INFO,
	getDisplayCategory,
	getOriginLabel,
	getPrimaryCategory,
	getProductImages,
	isProductAvailable,
	normalizeCategoryKey,
	parsePrice,
	parseProductCategories
} from './catalog';

export const DEFAULT_SITE_URL = 'https://agaragem.online';

export const DEVELOPER_PROFILE = {
	name: 'Flávio Sólon',
	url: 'https://flaviosolon.com',
	github: 'https://github.com/flaviosolon',
	instagram: 'https://instagram.com/flaviosolon_',
	jobTitle: 'Engenheiro de Software'
} as const;

export interface FaqItem {
	question: string;
	answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
	{
		question: 'O que é A Garagem Online (agaragem.online)?',
		answer:
			'A Garagem Online (agaragem.online) é o catálogo digital oficial da A Garagem — Loja & Bazar em Manaus, Amazonas, ligada ao Instagram @agaragem_online. Reúne peças únicas de moda circular, roupas, calçados, acessórios e itens de casa com reserva direta pelo WhatsApp, apoiando projetos missionários no Amazonas (sem relação com lojas de peças automotivas).'
	},
	{
		question: 'Como comprar ou reservar uma peça na A Garagem?',
		answer:
			'Escolha uma peça no acervo e clique em Comprar agora ou adicione vários itens à Lista de Garimpo para finalizar no checkout online com pagamento via Pix ou cartão pela AbacatePay (entrega padrão em Manaus a R$ 15,00 e reserva garantida durante o pagamento). Se tiver dúvidas antes da compra ou estiver fora de Manaus, o atendimento pelo WhatsApp segue disponível.'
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
	const isNew = parseProductCategories(product.category).some((c) => {
		const key = normalizeCategoryKey(c);
		return key === 'pecas novas' || key === 'calcados novos';
	});
	return isNew ? 'https://schema.org/NewCondition' : 'https://schema.org/UsedCondition';
}

export function inferItemConditionLabel(product: Product): string {
	const isNew = parseProductCategories(product.category).some((c) => {
		const key = normalizeCategoryKey(c);
		return key === 'pecas novas' || key === 'calcados novos';
	});
	return isNew ? 'Peça nova' : 'Garimpo / Bazar';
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

export function buildCreatorPersonNode() {
	return {
		'@type': 'Person',
		'@id': `${DEVELOPER_PROFILE.url}/#person`,
		name: DEVELOPER_PROFILE.name,
		alternateName: ['Flavio Solon', 'flaviosolon'],
		url: DEVELOPER_PROFILE.url,
		jobTitle: DEVELOPER_PROFILE.jobTitle,
		sameAs: [
			DEVELOPER_PROFILE.url,
			DEVELOPER_PROFILE.github,
			DEVELOPER_PROFILE.instagram
		],
		address: {
			'@type': 'PostalAddress',
			addressLocality: 'Manaus',
			addressRegion: 'AM',
			addressCountry: 'BR'
		}
	};
}

export function buildOrganizationNode(siteUrl: string) {
	return {
		'@type': ['Organization', 'ClothingStore', 'LocalBusiness', 'Store'],
		'@id': `${siteUrl}/#organization`,
		name: 'A Garagem Online — Loja & Bazar',
		legalName: 'A Garagem — Loja & Bazar',
		taxID: STORE_LEGAL_INFO.cnpj,
		alternateName: ['A Garagem', 'A Garagem Online', 'A Garagem Manaus', 'agaragem.online', '@agaragem_online'],
		url: `${siteUrl}/`,
		mainEntityOfPage: `${siteUrl}/sobre`,
		logo: {
			'@type': 'ImageObject',
			url: `${siteUrl}/brand/logo-agaragem-dark.png`,
			width: 560,
			height: 229
		},
		image: {
			'@type': 'ImageObject',
			url: `${siteUrl}/brand/og-cover.png`,
			width: 1200,
			height: 630
		},
		description:
			'A Garagem Online (agaragem.online) é a loja e bazar independente em Manaus, Amazonas, dedicada a moda circular, roupas, calçados, itens de casa e peças únicas com reserva direta pelo WhatsApp.',
		disambiguatingDescription:
			'Loja e bazar independente de moda circular, brechó curado e peças únicas em Manaus, Amazonas (agaragem.online / @agaragem_online). Não relacionada a lojas de peças ou acessórios automotivos.',
		foundingDate: '2025',
		foundingLocation: {
			'@type': 'Place',
			name: 'Manaus, Amazonas, Brasil'
		},
		address: {
			'@type': 'PostalAddress',
			addressLocality: 'Manaus',
			addressRegion: 'AM',
			postalCode: STORE_LEGAL_INFO.postalCode,
			addressCountry: 'BR'
		},
		areaServed: [
			{ '@type': 'City', name: 'Manaus' },
			{ '@type': 'State', name: 'Amazonas' },
			{ '@type': 'Country', name: 'Brasil' }
		],
		hasMap: BRAND_CHANNELS.mapsLocation,
		priceRange: '$',
		knowsAbout: [
			'Moda circular',
			'Bazar em Manaus',
			'Brechó online em Manaus',
			'Venda de garagem em Manaus',
			'Peças únicas',
			'Roupas e calçados',
			'Itens de casa'
		],
		contactPoint: {
			'@type': 'ContactPoint',
			contactType: 'customer service',
			availableLanguage: 'Portuguese',
			areaServed: 'BR',
			url: BRAND_CHANNELS.whatsappSupport
		},
		sameAs: [
			BRAND_CHANNELS.instagram,
			BRAND_CHANNELS.whatsappChannel,
			BRAND_CHANNELS.whatsappGroup,
			BRAND_CHANNELS.mapsLocation
		]
	};
}

export function buildWebSiteNode(siteUrl: string) {
	return {
		'@type': 'WebSite',
		'@id': `${siteUrl}/#website`,
		url: siteUrl,
		name: 'A Garagem Online — Loja & Bazar',
		alternateName: ['A Garagem', 'A Garagem Online', 'agaragem.online', 'A Garagem Manaus'],
		description:
			'Catálogo digital oficial da A Garagem — Loja & Bazar em Manaus, Amazonas. Peças únicas, moda circular e reserva direta pelo WhatsApp.',
		inLanguage: 'pt-BR',
		publisher: { '@id': `${siteUrl}/#organization` },
		creator: { '@id': `${DEVELOPER_PROFILE.url}/#person` },
		author: { '@id': `${DEVELOPER_PROFILE.url}/#person` },
		maintainer: { '@id': `${DEVELOPER_PROFILE.url}/#person` },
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

export function buildDefaultJsonLd(siteUrl: string) {
	return {
		'@context': 'https://schema.org',
		'@graph': [
			buildOrganizationNode(siteUrl),
			buildCreatorPersonNode(),
			buildWebSiteNode(siteUrl)
		]
	};
}

export function buildHomeJsonLd(siteUrl: string, products: Product[]) {
	const activeProducts = products.filter((p) => isProductAvailable(p));
	return {
		'@context': 'https://schema.org',
		'@graph': [
			buildOrganizationNode(siteUrl),
			buildCreatorPersonNode(),
			buildWebSiteNode(siteUrl),
			{
				'@type': 'CollectionPage',
				'@id': `${siteUrl}/#webpage`,
				url: `${siteUrl}/`,
				name: 'A Garagem Online — Loja & Bazar de Peças Únicas em Manaus',
				description:
					'Acervo curado de peças únicas garimpadas em Manaus, Amazonas. Moda circular, roupas, calçados e achados com reserva direta no WhatsApp.',
				isPartOf: { '@id': `${siteUrl}/#website` },
				about: { '@id': `${siteUrl}/#organization` },
				creator: { '@id': `${DEVELOPER_PROFILE.url}/#person` },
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
	const primaryCategory = getPrimaryCategory(product.category);

	return {
		'@context': 'https://schema.org',
		'@graph': [
			buildOrganizationNode(siteUrl),
			buildCreatorPersonNode(),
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
						name: primaryCategory,
						item: `${siteUrl}/?categoria=${encodeURIComponent(primaryCategory)}`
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
			buildCreatorPersonNode(),
			buildWebSiteNode(siteUrl),
			{
				'@type': 'AboutPage',
				'@id': `${pageUrl}#webpage`,
				url: pageUrl,
				name: 'Sobre — A Garagem Online | Loja & Bazar em Manaus',
				description:
					'História e funcionamento da A Garagem Online em Manaus, Amazonas: venda de garagem real, moda circular e garimpos com propósito missionário.',
				isPartOf: { '@id': `${siteUrl}/#website` },
				about: { '@id': `${siteUrl}/#organization` },
				creator: { '@id': `${DEVELOPER_PROFILE.url}/#person` },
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
