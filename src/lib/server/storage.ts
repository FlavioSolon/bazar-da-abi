import { getEnv } from './env';
import { getSupabaseAdminClient } from './supabase';

const BUCKET = 'products';
const CAMPAIGN_BUCKET = 'agaragem';
const MAX_CAMPAIGN_MEDIA_BYTES = 15 * 1024 * 1024;

function getPublicBucketUrl(bucket: string, key: string): string {
	const supabaseUrl = getEnv('PUBLIC_SUPABASE_URL').replace(/\/$/, '');
	return `${supabaseUrl}/storage/v1/object/public/${bucket}/${key}`;
}

function extractBucketKey(bucket: string, url: string | null | undefined): string | null {
	if (!url) return null;
	const cleanUrl = url.split('?')[0];
	const marker = `/storage/v1/object/public/${bucket}/`;
	const idx = cleanUrl.indexOf(marker);
	if (idx === -1) return null;
	const key = cleanUrl.slice(idx + marker.length);
	return key || null;
}

function resolveImageMeta(file: File): { contentType: string; ext: string } {
	const nameExt = file.name.split('.').pop()?.toLowerCase() || '';
	if (file.type === 'image/avif' || nameExt === 'avif') {
		return { contentType: 'image/avif', ext: 'avif' };
	}
	if (file.type === 'image/webp' || nameExt === 'webp') {
		return { contentType: 'image/webp', ext: 'webp' };
	}
	if (file.type === 'image/png' || nameExt === 'png') {
		return { contentType: 'image/png', ext: 'png' };
	}
	if (file.type === 'image/gif' || nameExt === 'gif') {
		return { contentType: 'image/gif', ext: 'gif' };
	}
	return { contentType: file.type || 'image/jpeg', ext: 'jpg' };
}

async function uploadBufferToBucket(
	bucket: string,
	key: string,
	bytes: Uint8Array,
	contentType: string,
	cacheControl = '31536000'
): Promise<string> {
	const supabase = getSupabaseAdminClient();
	const { error } = await supabase.storage.from(bucket).upload(key, bytes, {
		contentType,
		cacheControl,
		upsert: false
	});

	if (error) {
		throw new Error(`Erro no upload para Supabase Storage (${bucket}): ${error.message}`);
	}

	const { data } = supabase.storage.from(bucket).getPublicUrl(key);
	return data?.publicUrl || getPublicBucketUrl(bucket, key);
}

async function removeKeyFromBucket(bucket: string, key: string): Promise<void> {
	try {
		const supabase = getSupabaseAdminClient();
		const { error } = await supabase.storage.from(bucket).remove([key]);
		if (error) {
			console.warn(`Supabase Storage remove (${bucket}) failed:`, error.message);
		}
	} catch (err) {
		console.warn(`Supabase Storage remove (${bucket}) error:`, (err as Error).message);
	}
}

/**
 * Uploads client-optimized product image (WebP/JPEG from ProductForm) directly
 * to Supabase Storage using Web-standard Uint8Array compatible with Cloudflare Workers.
 */
export async function uploadProductImage(file: File | null | undefined): Promise<string | null> {
	if (!file || typeof file === 'string' || file.size === 0) return null;

	const { contentType, ext } = resolveImageMeta(file);
	const bytes = new Uint8Array(await file.arrayBuffer());
	const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${ext}`;
	return uploadBufferToBucket(BUCKET, fileName, bytes, contentType);
}

export async function deleteProductImageByUrl(url: string | null | undefined): Promise<void> {
	const key = extractBucketKey(BUCKET, url);
	if (!key) return;
	await removeKeyFromBucket(BUCKET, key);
}

/**
 * Uploads editorial banner image (client-optimized in BannerEditor) or video (mp4/webm)
 * into the public `agaragem` bucket under `campaigns/`.
 */
export async function uploadCampaignMedia(
	file: File | null | undefined
): Promise<{ url: string; mediaType: 'image' | 'video' } | null> {
	if (!file || typeof file === 'string' || file.size === 0) return null;
	if (file.size > MAX_CAMPAIGN_MEDIA_BYTES) {
		throw new Error('Arquivo de campanha excede o limite de 15 MB.');
	}

	const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name);
	const bytes = new Uint8Array(await file.arrayBuffer());

	if (isVideo) {
		const rawExt = file.name.split('.').pop()?.toLowerCase() || 'mp4';
		const ext = rawExt === 'webm' ? 'webm' : 'mp4';
		const contentType = ext === 'webm' ? 'video/webm' : 'video/mp4';
		const key = `campaigns/${Date.now()}-${Math.random().toString(36).substring(2)}.${ext}`;
		const url = await uploadBufferToBucket(CAMPAIGN_BUCKET, key, bytes, contentType);
		return { url, mediaType: 'video' };
	}

	const { contentType, ext } = resolveImageMeta(file);
	const key = `campaigns/${Date.now()}-${Math.random().toString(36).substring(2)}.${ext}`;
	const url = await uploadBufferToBucket(CAMPAIGN_BUCKET, key, bytes, contentType);
	return { url, mediaType: 'image' };
}

export async function deleteCampaignMediaByUrl(url: string | null | undefined): Promise<void> {
	const key = extractBucketKey(CAMPAIGN_BUCKET, url);
	if (!key || !key.startsWith('campaigns/')) return;
	await removeKeyFromBucket(CAMPAIGN_BUCKET, key);
}
