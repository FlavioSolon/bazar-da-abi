import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getEnv } from './env';
import { getSupabaseAdminClient } from './supabase';

const BUCKET = 'products';
const CAMPAIGN_BUCKET = 'agaragem';
const MAX_CAMPAIGN_MEDIA_BYTES = 15 * 1024 * 1024;
let cachedS3: S3Client | null = null;

function getS3Client(): S3Client | null {
	if (cachedS3) return cachedS3;

	const endpoint = getEnv('S3_ENDPOINT');
	const region = getEnv('S3_REGION', 'us-east-1');
	const accessKeyId = getEnv('S3_ACCESS_KEY_ID');
	const secretAccessKey = getEnv('S3_SECRET_ACCESS_KEY');

	if (!endpoint || !accessKeyId || !secretAccessKey) {
		return null;
	}

	cachedS3 = new S3Client({
		endpoint,
		region,
		credentials: { accessKeyId, secretAccessKey },
		forcePathStyle: true
	});

	return cachedS3;
}

function getPublicBucketUrl(bucket: string, key: string): string {
	const supabaseUrl = getEnv('PUBLIC_SUPABASE_URL').replace(/\/$/, '');
	if (supabaseUrl) {
		return `${supabaseUrl}/storage/v1/object/public/${bucket}/${key}`;
	}
	const endpoint = getEnv('S3_ENDPOINT').replace(/\/storage\/v1\/s3\/?$/, '');
	return `${endpoint}/storage/v1/object/public/${bucket}/${key}`;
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

async function uploadBufferToBucket(
	bucket: string,
	key: string,
	buffer: Buffer,
	contentType: string,
	cacheControl = '31536000'
): Promise<string> {
	try {
		const supabase = getSupabaseAdminClient();
		const { error } = await supabase.storage.from(bucket).upload(key, buffer, {
			contentType,
			cacheControl,
			upsert: false
		});

		if (!error) {
			const { data } = supabase.storage.from(bucket).getPublicUrl(key);
			if (data?.publicUrl) return data.publicUrl;
			return getPublicBucketUrl(bucket, key);
		}

		console.warn(`Supabase Storage upload (${bucket}) failed, trying S3 fallback:`, error.message);
	} catch (err) {
		console.warn(`Supabase Storage client (${bucket}) unavailable, trying S3 fallback:`, (err as Error).message);
	}

	const s3 = getS3Client();
	if (!s3) {
		throw new Error('Falha no upload para Supabase Storage e credenciais S3 ausentes.');
	}

	await s3.send(
		new PutObjectCommand({
			Bucket: bucket,
			Key: key,
			Body: buffer,
			ContentType: contentType
		})
	);

	return getPublicBucketUrl(bucket, key);
}

async function removeKeyFromBucket(bucket: string, key: string): Promise<void> {
	try {
		const supabase = getSupabaseAdminClient();
		const { error } = await supabase.storage.from(bucket).remove([key]);
		if (!error) return;
		console.warn(`Supabase Storage remove (${bucket}) failed, trying S3 fallback:`, error.message);
	} catch (err) {
		console.warn(`Supabase Storage remove (${bucket}) error, trying S3 fallback:`, (err as Error).message);
	}

	try {
		const s3 = getS3Client();
		if (!s3) return;
		await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
	} catch (err) {
		console.error(`Error deleting object from S3 (${bucket}):`, err);
	}
}

async function processImageBuffer(file: File): Promise<{
	buffer: Buffer;
	contentType: string;
	ext: string;
}> {
	const arrayBuffer = await file.arrayBuffer();
	const inputBuffer = Buffer.from(arrayBuffer);

	try {
		const { default: sharp } = await import('sharp');
		const processedBuffer = await sharp(inputBuffer)
			.rotate()
			.resize({ width: 800, height: 1000, fit: 'cover', withoutEnlargement: true })
			.webp({ quality: 82 })
			.toBuffer();

		return {
			buffer: processedBuffer,
			contentType: 'image/webp',
			ext: 'webp'
		};
	} catch (err) {
		console.warn('Sharp processing unavailable/failed, uploading original buffer:', (err as Error).message);
		const fallbackExt =
			file.type === 'image/webp'
				? 'webp'
				: file.type === 'image/png'
					? 'png'
					: file.name.split('.').pop()?.toLowerCase() || 'jpg';
		return {
			buffer: inputBuffer,
			contentType: file.type || 'image/jpeg',
			ext: fallbackExt
		};
	}
}

/**
 * Optimizes uploaded image (WEBP 800x1000 when sharp is available) and uploads
 * primarily via Supabase Storage SDK, falling back to S3 if configured.
 */
export async function uploadProductImage(file: File | null | undefined): Promise<string | null> {
	if (!file || typeof file === 'string' || file.size === 0) return null;

	const { buffer, contentType, ext } = await processImageBuffer(file);
	const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${ext}`;
	return uploadBufferToBucket(BUCKET, fileName, buffer, contentType);
}

export async function deleteProductImageByUrl(url: string | null | undefined): Promise<void> {
	const key = extractBucketKey(BUCKET, url);
	if (!key) return;
	await removeKeyFromBucket(BUCKET, key);
}

/**
 * Uploads editorial banner image (resized up to 1600px preserving aspect) or video (mp4/webm)
 * into the public `agaragem` bucket under `campaigns/`.
 */
export async function uploadCampaignMedia(
	file: File | null | undefined
): Promise<{ url: string; mediaType: 'image' | 'video' } | null> {
	if (!file || typeof file === 'string' || file.size === 0) return null;
	if (file.size > MAX_CAMPAIGN_MEDIA_BYTES) {
		throw new Error('Arquivo de campanha excede o limite de 15 MB.');
	}

	const isVideo =
		file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name);

	const arrayBuffer = await file.arrayBuffer();
	const inputBuffer = Buffer.from(arrayBuffer);

	if (isVideo) {
		const rawExt = file.name.split('.').pop()?.toLowerCase() || 'mp4';
		const ext = rawExt === 'webm' ? 'webm' : 'mp4';
		const contentType = ext === 'webm' ? 'video/webm' : 'video/mp4';
		const key = `campaigns/${Date.now()}-${Math.random().toString(36).substring(2)}.${ext}`;
		const url = await uploadBufferToBucket(CAMPAIGN_BUCKET, key, inputBuffer, contentType);
		return { url, mediaType: 'video' };
	}

	let buffer: Buffer = inputBuffer;
	let contentType = file.type || 'image/jpeg';
	let ext =
		file.type === 'image/webp'
			? 'webp'
			: file.type === 'image/png'
				? 'png'
				: file.name.split('.').pop()?.toLowerCase() || 'jpg';

	try {
		const { default: sharp } = await import('sharp');
		buffer = await sharp(inputBuffer)
			.rotate()
			.resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
			.webp({ quality: 84 })
			.toBuffer();
		contentType = 'image/webp';
		ext = 'webp';
	} catch (err) {
		console.warn('Sharp campaign resize unavailable, using original:', (err as Error).message);
	}

	const key = `campaigns/${Date.now()}-${Math.random().toString(36).substring(2)}.${ext}`;
	const url = await uploadBufferToBucket(CAMPAIGN_BUCKET, key, buffer, contentType);
	return { url, mediaType: 'image' };
}

export async function deleteCampaignMediaByUrl(url: string | null | undefined): Promise<void> {
	const key = extractBucketKey(CAMPAIGN_BUCKET, url);
	if (!key || !key.startsWith('campaigns/')) return;
	await removeKeyFromBucket(CAMPAIGN_BUCKET, key);
}
