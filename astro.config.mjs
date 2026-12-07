import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
	site: process.env.PUBLIC_SITE_URL || 'https://agaragem.online',
	output: 'server',
	adapter: cloudflare({
		imageService: 'passthrough',
		platformProxy: {
			enabled: true
		}
	}),
	integrations: [svelte()],
	image: {
		remotePatterns: [{ protocol: 'https', hostname: '**.supabase.co' }]
	},
	vite: {
		plugins: [tailwindcss()]
	}
});
