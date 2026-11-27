import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getEnv } from './env';
import { getSupabaseAdminClient } from './supabase';

const BUCKET = 'products';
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

function getPublicObjectUrl(fileName: string): string {
	const supabaseUrl = getEnv('PUBLIC_SUPABASE_URL').replace(/\/$/, '');
	if (supabaseUrl) {
		return `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${fileName}`;
	}
	const endpoint = getEnv('S3_ENDPOINT').replace(/\/storage\/v1\/s3\/?$/, '');
	return `${endpoint}/storage/v1/object/public/${BUCKET}/${fileName}`;
}

function extractStorageKey(url: string | null | undefined): string | null {
	if (!url) return null;
	const cleanUrl = url.split('?')[0];
	const marker = `/storage/v1/object/public/${BUCKET}/`;
	const idx = cleanUrl.indexOf(marker);
	if (idx === -1) return null;
	const key = cleanUrl.slice(idx + marker.length);
	return key || null;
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

	// Primary path: Supabase Storage SDK (works seamlessly on Netlify and localhost)
	try {
		const supabase = getSupabaseAdminClient();
		const { error } = await supabase.storage.from(BUCKET).upload(fileName, buffer, {
			contentType,
			cacheControl: '31536000',
			upsert: false
		});

		if (!error) {
			const { data } = supabase.storage.from(BUCKET).getPublicUrl(fileName);
			if (data?.publicUrl) return data.publicUrl;
			return getPublicObjectUrl(fileName);
		}

		console.warn('Supabase Storage upload failed, trying S3 fallback:', error.message);
	} catch (err) {
		console.warn('Supabase Storage client unavailable, trying S3 fallback:', (err as Error).message);
	}

	// Fallback path: S3-compatible endpoint
	const s3 = getS3Client();
	if (!s3) {
		throw new Error('Falha no upload para Supabase Storage e credenciais S3 ausentes.');
	}

	await s3.send(
		new PutObjectCommand({
			Bucket: BUCKET,
			Key: fileName,
			Body: buffer,
			ContentType: contentType
		})
	);

	return getPublicObjectUrl(fileName);
}

export async function deleteProductImageByUrl(url: string | null | undefined): Promise<void> {
	const key = extractStorageKey(url);
	if (!key) return;

	try {
		const supabase = getSupabaseAdminClient();
		const { error } = await supabase.storage.from(BUCKET).remove([key]);
		if (!error) return;
		console.warn('Supabase Storage remove failed, trying S3 fallback:', error.message);
	} catch (err) {
		console.warn('Supabase Storage remove error, trying S3 fallback:', (err as Error).message);
	}

	try {
		const s3 = getS3Client();
		if (!s3) return;
		await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
	} catch (err) {
		console.error('Error deleting image from S3:', err);
	}
}
