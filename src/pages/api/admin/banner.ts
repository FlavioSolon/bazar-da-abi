import type { APIRoute } from 'astro';
import { DEFAULT_HOME_BANNER, type HomeBannerTone } from '../../../lib/siteConfig';
import { getHomeBanner, saveHomeBanner } from '../../../lib/server/siteConfig';
import { deleteCampaignMediaByUrl, uploadCampaignMedia } from '../../../lib/server/storage';

export const GET: APIRoute = async () => {
	try {
		const banner = await getHomeBanner();
		return new Response(JSON.stringify({ banner }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		});
	} catch (err) {
		return new Response(JSON.stringify({ error: (err as Error).message }), {
			status: 500,
			headers: { 'Content-Type': 'application/json' }
		});
	}
};

export const POST: APIRoute = async ({ request }) => {
	try {
		const contentType = request.headers.get('content-type') || '';
		const current = await getHomeBanner();

		if (contentType.includes('application/json')) {
			const body = (await request.json().catch(() => ({}))) as { action?: string };
			if (body.action === 'reset') {
				await Promise.all([
					deleteCampaignMediaByUrl(current.mediaUrl),
					deleteCampaignMediaByUrl(current.posterUrl),
					deleteCampaignMediaByUrl(current.secondaryImageUrl)
				]);
				const banner = await saveHomeBanner({ ...DEFAULT_HOME_BANNER });
				return new Response(JSON.stringify({ banner }), {
					status: 200,
					headers: { 'Content-Type': 'application/json' }
				});
			}
			return new Response(JSON.stringify({ error: 'Ação inválida.' }), {
				status: 400,
				headers: { 'Content-Type': 'application/json' }
			});
		}

		const formData = await request.formData();
		const enabled = formData.get('enabled')?.toString() !== 'false';
		const eyebrow = formData.get('eyebrow')?.toString().trim() ?? current.eyebrow;
		const title = formData.get('title')?.toString().trim() || current.title;
		const subtitle = formData.get('subtitle')?.toString().trim() ?? current.subtitle;
		const ctaLabel = formData.get('ctaLabel')?.toString().trim() || current.ctaLabel;
		const ctaHref = formData.get('ctaHref')?.toString().trim() || current.ctaHref;
		const secondaryCtaLabel = formData.get('secondaryCtaLabel')?.toString().trim() ?? '';
		const secondaryCtaHref = formData.get('secondaryCtaHref')?.toString().trim() ?? '';

		const rawTone = formData.get('accentTone')?.toString();
		const accentTone: HomeBannerTone =
			rawTone === 'burgundy' || rawTone === 'olive' || rawTone === 'obsidian'
				? rawTone
				: current.accentTone;

		const useDefaultMedia = formData.get('useDefaultMedia')?.toString() === 'true';
		const removeSecondaryImage = formData.get('removeSecondaryImage')?.toString() === 'true';

		const mediaFile = formData.get('mediaFile') as File | null;
		const posterFile = formData.get('posterFile') as File | null;
		const secondaryImageFile = formData.get('secondaryImageFile') as File | null;

		let mediaType = current.mediaType;
		let mediaUrl = current.mediaUrl;
		let posterUrl = current.posterUrl;
		let secondaryImageUrl = current.secondaryImageUrl;

		if (useDefaultMedia) {
			await Promise.all([
				deleteCampaignMediaByUrl(current.mediaUrl),
				deleteCampaignMediaByUrl(current.posterUrl),
				deleteCampaignMediaByUrl(current.secondaryImageUrl)
			]);
			mediaType = DEFAULT_HOME_BANNER.mediaType;
			mediaUrl = DEFAULT_HOME_BANNER.mediaUrl;
			posterUrl = DEFAULT_HOME_BANNER.posterUrl;
			secondaryImageUrl = DEFAULT_HOME_BANNER.secondaryImageUrl;
		} else {
			if (mediaFile && mediaFile.size > 0) {
				const uploaded = await uploadCampaignMedia(mediaFile);
				if (uploaded) {
					await deleteCampaignMediaByUrl(current.mediaUrl);
					mediaUrl = uploaded.url;
					mediaType = uploaded.mediaType;
					if (uploaded.mediaType === 'image') {
						await deleteCampaignMediaByUrl(current.posterUrl);
						posterUrl = '';
					}
				}
			}

			if (posterFile && posterFile.size > 0) {
				const uploadedPoster = await uploadCampaignMedia(posterFile);
				if (uploadedPoster && uploadedPoster.mediaType === 'image') {
					await deleteCampaignMediaByUrl(current.posterUrl);
					posterUrl = uploadedPoster.url;
				}
			}

			if (secondaryImageFile && secondaryImageFile.size > 0) {
				const uploadedSecondary = await uploadCampaignMedia(secondaryImageFile);
				if (uploadedSecondary && uploadedSecondary.mediaType === 'image') {
					await deleteCampaignMediaByUrl(current.secondaryImageUrl);
					secondaryImageUrl = uploadedSecondary.url;
				}
			} else if (removeSecondaryImage) {
				await deleteCampaignMediaByUrl(current.secondaryImageUrl);
				secondaryImageUrl = '';
			}
		}

		const banner = await saveHomeBanner({
			enabled,
			eyebrow,
			title,
			subtitle,
			ctaLabel,
			ctaHref,
			secondaryCtaLabel,
			secondaryCtaHref,
			mediaType,
			mediaUrl,
			posterUrl,
			secondaryImageUrl,
			accentTone
		});

		return new Response(JSON.stringify({ banner }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		});
	} catch (err) {
		return new Response(
			JSON.stringify({ error: (err as Error).message || 'Erro ao salvar banner.' }),
			{
				status: 500,
				headers: { 'Content-Type': 'application/json' }
			}
		);
	}
};
