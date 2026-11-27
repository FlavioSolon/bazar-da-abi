export function getEnv(key: string, fallback = ''): string {
	const procVal = typeof process !== 'undefined' ? process.env?.[key] : undefined;
	if (procVal !== undefined && procVal !== '') return procVal;

	const metaFallbacks: Record<string, string | undefined> = {
		PUBLIC_SITE_URL: import.meta.env.PUBLIC_SITE_URL,
		PUBLIC_SUPABASE_URL: import.meta.env.PUBLIC_SUPABASE_URL,
		PUBLIC_SUPABASE_ANON_KEY: import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
		SUPABASE_ANON_KEY: import.meta.env.SUPABASE_ANON_KEY,
		SUPABASE_SERVICE_ROLE_KEY: import.meta.env.SUPABASE_SERVICE_ROLE_KEY,
		SUPABASE_JWT_SECRET: import.meta.env.SUPABASE_JWT_SECRET,
		S3_ENDPOINT: import.meta.env.S3_ENDPOINT,
		S3_REGION: import.meta.env.S3_REGION,
		S3_ACCESS_KEY_ID: import.meta.env.S3_ACCESS_KEY_ID,
		S3_SECRET_ACCESS_KEY: import.meta.env.S3_SECRET_ACCESS_KEY,
		ADMIN_PASSWORD_HASH: import.meta.env.ADMIN_PASSWORD_HASH,
		ADMIN_SESSION_SECRET: import.meta.env.ADMIN_SESSION_SECRET,
		PUBLIC_WHATSAPP_NUMBER: import.meta.env.PUBLIC_WHATSAPP_NUMBER
	};

	const metaVal = metaFallbacks[key] ?? (import.meta.env as Record<string, string | undefined>)[key];
	if (metaVal !== undefined && metaVal !== '') return metaVal;

	return fallback;
}
