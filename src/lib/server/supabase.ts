import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from './env';

let publicClient: SupabaseClient | null = null;
let publicClientKey = '';
let adminClient: SupabaseClient | null = null;
let adminClientKey = '';

export function getSupabaseClient(): SupabaseClient {
	const url = getEnv('PUBLIC_SUPABASE_URL');
	const key = getEnv('PUBLIC_SUPABASE_ANON_KEY') || getEnv('SUPABASE_ANON_KEY');

	if (!url || !key) {
		throw new Error('Configuração do Supabase ausente (PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY).');
	}

	const cacheKey = `${url}|${key}`;
	if (publicClient && publicClientKey === cacheKey) return publicClient;

	publicClient = createClient(url, key);
	publicClientKey = cacheKey;
	return publicClient;
}

export function getSupabaseAdminClient(): SupabaseClient {
	const url = getEnv('PUBLIC_SUPABASE_URL');
	const key =
		getEnv('SUPABASE_SERVICE_ROLE_KEY') ||
		getEnv('PUBLIC_SUPABASE_ANON_KEY') ||
		getEnv('SUPABASE_ANON_KEY');

	if (!url || !key) {
		throw new Error('Configuração do Supabase Admin ausente.');
	}

	const cacheKey = `${url}|${key}`;
	if (adminClient && adminClientKey === cacheKey) return adminClient;

	adminClient = createClient(url, key, {
		auth: { persistSession: false, autoRefreshToken: false }
	});
	adminClientKey = cacheKey;
	return adminClient;
}
