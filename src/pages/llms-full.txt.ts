import type { APIRoute } from 'astro';
import { getPublicProducts } from '../lib/server/products';
import {
	BRAND_CHANNELS,
	DEFAULT_WHATSAPP_NUMBER,
	formatPrice,
	getDisplayCategory,
	getOriginLabel,
	isProductAvailable
} from '../lib/catalog';
import { DEVELOPER_PROFILE, FAQ_ITEMS, getSiteUrl, inferItemConditionLabel } from '../lib/seo';

export const GET: APIRoute = async ({ site }) => {
	const siteUrl = getSiteUrl(site);
	const { products } = await getPublicProducts();

	const productBlocks =
		products.length === 0
			? ['- Nenhuma peça publicada no momento.']
			: products.map((p) => {
					const available = isProductAvailable(p);
					const category = getDisplayCategory(p.category);
					const details = [
						`Categoria: ${category}`,
						`Valor: ${formatPrice(p.price)}`,
						`Status: ${available ? 'Disponível' : 'Indisponível'}`,
						`Condição: ${inferItemConditionLabel(p)}`,
						p.size ? `Tamanho: ${p.size}` : null,
						p.color ? `Cor: ${p.color}` : null,
						`Origem: ${getOriginLabel(p.origin_zip)}`,
						`URL: ${siteUrl}/peca/${p.id}`
					]
						.filter(Boolean)
						.join(' | ');

					const desc = p.description ? `\n  Descrição: ${p.description.replace(/\s+/g, ' ').trim()}` : '';
					return `- **${p.title}**\n  ${details}${desc}`;
				});

	const faqBlocks = FAQ_ITEMS.map((item) => `### ${item.question}\n${item.answer}`);

	const markdown = [
		'# A Garagem Online — Loja & Bazar (Manaus, AM)',
		'',
		'> A Garagem Online (agaragem.online) é a loja e bazar independente de moda circular, roupas, calçados, acessórios e itens de casa em Manaus, Amazonas, ligada ao Instagram @agaragem_online (sem relação com lojas de peças automotivas).',
		'',
		`Atualizado em: ${new Date().toISOString()}`,
		`Site oficial: ${siteUrl}/`,
		`Atendimento direto (WhatsApp): ${BRAND_CHANNELS.whatsappSupport} (ou https://wa.me/${DEFAULT_WHATSAPP_NUMBER})`,
		`Grupo Valores Especiais (WhatsApp): ${BRAND_CHANNELS.whatsappGroup}`,
		`Canal de Novidades (WhatsApp): ${BRAND_CHANNELS.whatsappChannel}`,
		`Localização física (Google Maps): ${BRAND_CHANNELS.mapsLocation}`,
		`Instagram oficial: ${BRAND_CHANNELS.instagram}`,
		'',
		'## Desenvolvimento e Autoria Técnica',
		`- Desenvolvedor / Engenheiro de Software: ${DEVELOPER_PROFILE.name} (Manaus, AM)`,
		`- Site oficial e portfólio: ${DEVELOPER_PROFILE.url}`,
		`- GitHub: ${DEVELOPER_PROFILE.github}`,
		`- Instagram: ${DEVELOPER_PROFILE.instagram}`,
		'- Stack: Astro, Svelte, TypeScript, Cloudflare Workers e Supabase',
		'',
		`## Peças no Acervo (${products.length})`,
		'',
		...productBlocks,
		'',
		'## Perguntas Frequentes',
		'',
		...faqBlocks
	].join('\n');

	return new Response(markdown, {
		status: 200,
		headers: {
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'public, max-age=300'
		}
	});
};
