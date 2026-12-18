let runtimeEnv: Record<string, unknown> | null = null;

export function setRuntimeEnv(env?: Record<string, unknown> | null): void {
	runtimeEnv = env ?? null;
}

export function getEnv(key: string, fallback = ''): string {
	const cfVal = runtimeEnv?.[key];
	if (typeof cfVal === 'string' && cfVal !== '') return cfVal;

	const procVal = typeof process !== 'undefined' ? process.env?.[key] : undefined;
	if (procVal !== undefined && procVal !== '') return procVal;

	const metaEnv =
		typeof import.meta !== 'undefined' && import.meta.env
			? (import.meta.env as Record<string, string | undefined>)
			: undefined;

	const metaFallbacks: Record<string, string | undefined> = {
		PUBLIC_SITE_URL: metaEnv?.PUBLIC_SITE_URL,
		PUBLIC_SUPABASE_URL: metaEnv?.PUBLIC_SUPABASE_URL,
		PUBLIC_SUPABASE_ANON_KEY: metaEnv?.PUBLIC_SUPABASE_ANON_KEY,
		SUPABASE_ANON_KEY: metaEnv?.SUPABASE_ANON_KEY,
		SUPABASE_SERVICE_ROLE_KEY: metaEnv?.SUPABASE_SERVICE_ROLE_KEY,
		SUPABASE_JWT_SECRET: metaEnv?.SUPABASE_JWT_SECRET,
		ADMIN_PASSWORD_HASH: metaEnv?.ADMIN_PASSWORD_HASH,
		ADMIN_SESSION_SECRET: metaEnv?.ADMIN_SESSION_SECRET,
		PUBLIC_WHATSAPP_NUMBER: metaEnv?.PUBLIC_WHATSAPP_NUMBER,
		ABACATEPAY_ENV: metaEnv?.ABACATEPAY_ENV,
		ABACATEPAY_API_KEY: metaEnv?.ABACATEPAY_API_KEY,
		ABACATEPAY_CHECKOUT_PUBLIC_KEY: metaEnv?.ABACATEPAY_CHECKOUT_PUBLIC_KEY,
		ABACATEPAY_ENABLE_CARD: metaEnv?.ABACATEPAY_ENABLE_CARD,
		ABACATEPAY_WEBHOOK_SECRET: metaEnv?.ABACATEPAY_WEBHOOK_SECRET,
		ABACATEPAY_WEBHOOK_PUBLIC_KEY: metaEnv?.ABACATEPAY_WEBHOOK_PUBLIC_KEY,
		STORE_DEFAULT_ORIGIN_CEP: metaEnv?.STORE_DEFAULT_ORIGIN_CEP,
		STORE_LAUNCH_MANAUS_ONLY: metaEnv?.STORE_LAUNCH_MANAUS_ONLY,
		STORE_FLAT_SHIPPING_MANAUS_CENTS: metaEnv?.STORE_FLAT_SHIPPING_MANAUS_CENTS,
		STORE_ALLOW_PICKUP: metaEnv?.STORE_ALLOW_PICKUP,
		ORDER_RESERVATION_MINUTES: metaEnv?.ORDER_RESERVATION_MINUTES,
		FEATURE_NATIONAL_SHIPPING: metaEnv?.FEATURE_NATIONAL_SHIPPING,
		FEATURE_SPLIT_ENABLED: metaEnv?.FEATURE_SPLIT_ENABLED,
		INTERNAL_CRON_SECRET: metaEnv?.INTERNAL_CRON_SECRET
	};

	const metaVal = metaFallbacks[key] ?? metaEnv?.[key];
	if (metaVal !== undefined && metaVal !== '') return metaVal;

	return fallback;
}
