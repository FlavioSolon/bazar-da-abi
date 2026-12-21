import type { APIRoute } from 'astro';
import { getPublicProducts } from '../lib/server/products';
import { getCategories } from '../lib/server/siteConfig';
import {
	BRAND_CHANNELS,
	DEFAULT_WHATSAPP_NUMBER,
	getAvailableCategories,
	isProductAvailable,
	matchesCategory
} from '../lib/catalog';
import { DEVELOPER_PROFILE, getSiteUrl } from '../lib/seo';

export const GET: APIRoute = async ({ site }) => {
	const siteUrl = getSiteUrl(site);
	const [{ products }, managed] = await Promise.all([getPublicProducts(), getCategories()]);
	const categories = getAvailableCategories(
		products,
		managed.map((c) => c.name)
	).filter((c) => c !== 'Todos');
	const activeCount = products.filter((p) => isProductAvailable(p)).length;

	const categoryLines = categories.map((cat) => {
		const count = products.filter(
			(p) => isProductAvailable(p) && matchesCategory(p.category, cat)
		).length;
		return `- [${cat}](${siteUrl}/?categoria=${encodeURIComponent(cat)}): ${count} peça(s) disponível(is)`;
	});

	const markdown = [
		'# A Garagem Online — Loja & Bazar (Manaus, AM)',
		'',
		'> A Garagem Online (agaragem.online) é a loja e bazar independente de moda circular, roupas, calçados, acessórios e itens de casa em Manaus, Amazonas, ligada ao perfil oficial @agaragem_online (sem relação com lojas de peças automotivas).',
		'',
		'## Dados da Loja',
		`- Site oficial: ${siteUrl}/`,
		'- Nome / Marca: A Garagem Online — Loja & Bazar (@agaragem_online)',
		'- Segmento: Moda circular, brechó curado, peças únicas, roupas, calçados e itens de casa (Manaus, AM — sem relação com autopeças)',
		'- Cidade / Estado: Manaus, AM — Brasil',
		`- Localização física (Google Maps): ${BRAND_CHANNELS.mapsLocation}`,
		`- Peças disponíveis no acervo atual: ${activeCount}`,
		`- Atendimento direto (WhatsApp): ${BRAND_CHANNELS.whatsappSupport} (ou https://wa.me/${DEFAULT_WHATSAPP_NUMBER})`,
		`- Grupo Valores Especiais (WhatsApp): ${BRAND_CHANNELS.whatsappGroup}`,
		`- Canal de Novidades (WhatsApp): ${BRAND_CHANNELS.whatsappChannel}`,
		`- Instagram oficial: ${BRAND_CHANNELS.instagram}`,
		'- Fluxo de compra: Checkout online via AbacatePay (Pix e cartão) com reserva temporária contra venda duplicada e entrega padrão em Manaus (AM) a R$ 15,00; dúvidas e consultas fora de Manaus via WhatsApp oficial.',
		'',
		'## Desenvolvimento e Autoria Técnica',
		`- Desenvolvedor / Engenheiro de Software: ${DEVELOPER_PROFILE.name} (Manaus, AM)`,
		`- Site oficial e portfólio: ${DEVELOPER_PROFILE.url}`,
		`- GitHub: ${DEVELOPER_PROFILE.github}`,
		`- Instagram: ${DEVELOPER_PROFILE.instagram}`,
		'- Stack: Astro, Svelte, TypeScript, Cloudflare Workers e Supabase',
		'',
		'## Páginas Principais',
		`- [Acervo Atual](${siteUrl}/): Catálogo completo em Grade Editorial e Índice Técnico com filtros na URL.`,
		`- [Sobre a Garagem](${siteUrl}/sobre): História da loja física em Manaus, propósito missionário, ficha técnica e perguntas frequentes.`,
		`- [Inventário Completo para IA](${siteUrl}/llms-full.txt): Lista estruturada com todas as peças, preços em BRL, tamanhos e links diretos.`,
		`- [Créditos Técnicos (humans.txt)](${siteUrl}/humans.txt): Ficha de autoria e desenvolvimento.`,
		`- [Mapa do Site XML](${siteUrl}/sitemap.xml): Índice atualizado de URLs.`,
		'',
		'## Categorias do Acervo',
		...categoryLines
	].join('\n');

	return new Response(markdown, {
		status: 200,
		headers: {
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'public, max-age=300'
		}
	});
};
