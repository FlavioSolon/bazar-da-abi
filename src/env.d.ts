/// <reference types="astro/client" />
/// <reference path="../worker-configuration.d.ts" />
declare namespace App {
	interface Locals {
		isAdmin: boolean;
		runtime?: import('@astrojs/cloudflare').Runtime<Env>;
	}
}
