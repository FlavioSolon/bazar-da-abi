import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getEnv } from './env';

let publicClient: SupabaseClient | null = null;
let adminClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
	if (publicClient) return publicClient;

	const url = getEnv('PUBLIC_SUPABASE_URL');
	const key = getEnv('PUBLIC_SUPABASE_ANON_KEY') || getEnv('SUPABASE_ANON_KEY');

	if (!url || !key) {
		throw new Error('Configuração do Supabase ausente (PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY).');
	}

	publicClient = createClient(url, key);
	return publicClient;
}

export function getSupabaseAdminClient(): SupabaseClient {
	if (adminClient) return adminClient;

	const url = getEnv('PUBLIC_SUPABASE_URL');
	const key =
		getEnv('SUPABASE_SERVICE_ROLE_KEY') ||
		getEnv('PUBLIC_SUPABASE_ANON_KEY') ||
		getEnv('SUPABASE_ANON_KEY');

	if (!url || !key) {
		throw new Error('Configuração do Supabase Admin ausente.');
	}

	adminClient = createClient(url, key, {
		auth: { persistSession: false, autoRefreshToken: false }
	});
	return adminClient;
}
