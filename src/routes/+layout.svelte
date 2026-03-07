<script>
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';

	import { page } from '$app/stores';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{@render children()}
