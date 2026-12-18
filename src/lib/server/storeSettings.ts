import {
	DEFAULT_STORE_SETTINGS,
	normalizeCep,
	type PublicStoreSettings,
	type StoreSettings
} from '../checkout';
import { getEnv } from './env';
import { getSupabaseAdminClient } from './supabase';

function envBoolean(key: string, fallback: boolean): boolean {
	const raw = getEnv(key);
	if (!raw) return fallback;
	return raw.trim().toLowerCase() === 'true';
}

function envInt(key: string, fallback: number): number {
	const raw = getEnv(key);
	if (!raw) return fallback;
	const parsed = Number.parseInt(raw, 10);
	return Number.isFinite(parsed) ? parsed : fallback;
}

export function getEnvFallbackStoreSettings(): StoreSettings {
	const defaultCep = normalizeCep(getEnv('STORE_DEFAULT_ORIGIN_CEP')) || DEFAULT_STORE_SETTINGS.defaultOriginCep;
	return {
		id: 1,
		manausOnly: envBoolean('STORE_LAUNCH_MANAUS_ONLY', DEFAULT_STORE_SETTINGS.manausOnly),
		flatShippingManausCents: Math.max(
			0,
			envInt('STORE_FLAT_SHIPPING_MANAUS_CENTS', DEFAULT_STORE_SETTINGS.flatShippingManausCents)
		),
		allowPickup: envBoolean('STORE_ALLOW_PICKUP', DEFAULT_STORE_SETTINGS.allowPickup),
		nationalShippingEnabled: envBoolean(
			'FEATURE_NATIONAL_SHIPPING',
			DEFAULT_STORE_SETTINGS.nationalShippingEnabled
		),
		splitEnabled: envBoolean('FEATURE_SPLIT_ENABLED', DEFAULT_STORE_SETTINGS.splitEnabled),
		defaultOriginCep: /^[0-9]{8}$/.test(defaultCep)
			? defaultCep
			: DEFAULT_STORE_SETTINGS.defaultOriginCep,
		reservationMinutes: Math.min(
			120,
			Math.max(5, envInt('ORDER_RESERVATION_MINUTES', DEFAULT_STORE_SETTINGS.reservationMinutes))
		)
	};
}

export async function getStoreSettings(): Promise<StoreSettings> {
	const fallback = getEnvFallbackStoreSettings();
	try {
		const supabase = getSupabaseAdminClient();
		const { data, error } = await supabase
			.from('store_settings')
			.select('*')
			.eq('id', 1)
			.maybeSingle();

		if (error || !data) {
			return fallback;
		}

		return {
			id: 1,
			manausOnly: typeof data.manaus_only === 'boolean' ? data.manaus_only : fallback.manausOnly,
			flatShippingManausCents:
				typeof data.flat_shipping_manaus_cents === 'number'
					? data.flat_shipping_manaus_cents
					: fallback.flatShippingManausCents,
			allowPickup: typeof data.allow_pickup === 'boolean' ? data.allow_pickup : fallback.allowPickup,
			nationalShippingEnabled:
				typeof data.national_shipping_enabled === 'boolean'
					? data.national_shipping_enabled
					: fallback.nationalShippingEnabled,
			splitEnabled: typeof data.split_enabled === 'boolean' ? data.split_enabled : fallback.splitEnabled,
			defaultOriginCep:
				typeof data.default_origin_cep === 'string' && /^[0-9]{8}$/.test(data.default_origin_cep)
					? data.default_origin_cep
					: fallback.defaultOriginCep,
			reservationMinutes:
				typeof data.reservation_minutes === 'number'
					? data.reservation_minutes
					: fallback.reservationMinutes,
			updatedAt: typeof data.updated_at === 'string' ? data.updated_at : undefined
		};
	} catch {
		return fallback;
	}
}

export function toPublicStoreSettings(settings: StoreSettings): PublicStoreSettings {
	return {
		manausOnly: settings.manausOnly,
		flatShippingManausCents: settings.flatShippingManausCents,
		allowPickup: settings.allowPickup,
		nationalShippingEnabled: settings.nationalShippingEnabled,
		splitEnabled: settings.splitEnabled,
		defaultOriginCep: settings.defaultOriginCep,
		reservationMinutes: settings.reservationMinutes
	};
}

export interface StoreSettingsUpdateInput {
	manausOnly?: boolean;
	flatShippingManausCents?: number;
	allowPickup?: boolean;
	defaultOriginCep?: string;
	reservationMinutes?: number;
	nationalShippingEnabled?: boolean;
	splitEnabled?: boolean;
}

export async function updateStoreSettings(patch: StoreSettingsUpdateInput): Promise<StoreSettings> {
	const supabase = getSupabaseAdminClient();
	const current = await getStoreSettings();

	const payload: Record<string, unknown> = {
		id: 1,
		manaus_only: patch.manausOnly ?? current.manausOnly,
		flat_shipping_manaus_cents: patch.flatShippingManausCents ?? current.flatShippingManausCents,
		allow_pickup: patch.allowPickup ?? current.allowPickup,
		national_shipping_enabled: patch.nationalShippingEnabled ?? current.nationalShippingEnabled,
		split_enabled: patch.splitEnabled ?? current.splitEnabled,
		default_origin_cep: patch.defaultOriginCep
			? normalizeCep(patch.defaultOriginCep) || current.defaultOriginCep
			: current.defaultOriginCep,
		reservation_minutes: patch.reservationMinutes ?? current.reservationMinutes,
		updated_at: new Date().toISOString()
	};

	const { error } = await supabase.from('store_settings').upsert(payload, { onConflict: 'id' });
	if (error) {
		throw new Error(`Falha ao salvar configurações operacionais: ${error.message}`);
	}

	return getStoreSettings();
}
