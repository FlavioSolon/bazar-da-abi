import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import netlify from '@astrojs/netlify';
import tailwindcss from '@tailwindcss/vite';

/** @param {unknown} plugins @returns {unknown[]} */
function filterVitePlugins(plugins) {
	if (!Array.isArray(plugins)) return [];
	return plugins
		.map((entry) => (Array.isArray(entry) ? filterVitePlugins(entry) : entry))
		.filter((entry) => {
			if (Array.isArray(entry)) return entry.length > 0;
			return !(
				entry &&
				typeof entry === 'object' &&
				'name' in entry &&
				entry.name === 'vite-plugin-netlify'
			);
		});
}

/**
 * Prevents @netlify/edge-functions-dev from spawning Deno with incompatible
 * `--allow-scripts` flags during plain `astro dev`, while keeping production
 * `@astrojs/netlify` builds intact.
 * @returns {import('astro').AstroIntegration}
 */
function disableBrokenNetlifyViteDev() {
	return {
		name: 'disable-broken-netlify-vite-dev',
		hooks: {
			'astro:config:setup': ({ config, command }) => {
				if (command !== 'dev' || !config.vite?.plugins) return;
				// @ts-expect-error filtering internal Vite plugins array added by @astrojs/netlify
				config.vite.plugins = filterVitePlugins(config.vite.plugins);
			}
		}
	};
}

export default defineConfig({
	site: process.env.PUBLIC_SITE_URL || 'https://agaragem.netlify.app',
	output: 'server',
	adapter: netlify({ devFeatures: false }),
	integrations: [svelte(), disableBrokenNetlifyViteDev()],
	image: {
		remotePatterns: [{ protocol: 'https', hostname: '**.supabase.co' }]
	},
	vite: {
		plugins: [tailwindcss()]
	}
});
