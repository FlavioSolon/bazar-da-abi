import {
	BRAND_CHANNELS,
	CANONICAL_CATEGORIES,
	getDisplayCategory,
	normalizeCategoryKey
} from './catalog';

export interface CategoryItem {
	id: string;
	name: string;
	position: number;
}

export type HomeBannerTone = 'burgundy' | 'olive' | 'obsidian';

export interface HomeBannerConfig {
	enabled: boolean;
	eyebrow: string;
	title: string;
	subtitle: string;
	ctaLabel: string;
	ctaHref: string;
	secondaryCtaLabel: string;
	secondaryCtaHref: string;
	mediaType: 'video' | 'image';
	mediaUrl: string;
	posterUrl: string;
	secondaryImageUrl: string;
	accentTone: HomeBannerTone;
	updatedAt?: string;
}

export function slugifyCategoryId(name: string): string {
	const slug = normalizeCategoryKey(name)
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
	return slug || `cat-${Date.now()}`;
}

export function buildDefaultCategories(): CategoryItem[] {
	return CANONICAL_CATEGORIES.map((name, idx) => ({
		id: slugifyCategoryId(name),
		name: getDisplayCategory(name),
		position: idx
	}));
}

export const DEFAULT_HOME_BANNER: HomeBannerConfig = {
	enabled: true,
	eyebrow: 'Destaque · 1 Ano de A Garagem',
	title: 'Um ano de bazar — e o presente é de vocês.',
	subtitle:
		'Voltamos com o site fresquinho para celebrar 1 ano de A Garagem em Manaus. Peças únicas garimpadas à mão, curadoria independente e reserva direta pelo WhatsApp.',
	ctaLabel: 'Explorar Acervo',
	ctaHref: '#acervo',
	secondaryCtaLabel: 'Grupo Valores Especiais',
	secondaryCtaHref: BRAND_CHANNELS.whatsappGroup,
	mediaType: 'video',
	mediaUrl: '/brand/campaigns/aniversario-1-ano.mp4',
	posterUrl: '/brand/campaigns/aniversario-1-ano-poster.jpg',
	secondaryImageUrl: '/brand/campaigns/site-fresquinho.jpg',
	accentTone: 'burgundy'
};
