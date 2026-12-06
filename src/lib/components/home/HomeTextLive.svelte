<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '$lib/components/ui';
	import TelescopicText from '$lib/components/ui/TelescopicText.svelte';
	import { demoRequested, HOME_TEXT_API, HOME_TEXT_EDIT, readDemoText } from '$lib/home-text';
	import { ownerSignedIn } from '$lib/owner';
	import { cleanTelescope } from '$lib/telescope';
	import { wikiHref } from '$lib/wiki/links';

	interface Props {
		/** The text the page was built with. */
		source: string;
	}

	let { source }: Props = $props();

	// What was saved since the build, once the browser has asked.
	let newer = $state<string | null>(null);
	let mode = $state<'off' | 'owner' | 'demo'>('off');

	onMount(async () => {
		if (demoRequested()) {
			mode = 'demo';
			newer = cleanTelescope(readDemoText());
			return;
		}
		void ownerSignedIn().then((signedIn) => signedIn && (mode = 'owner'));
		try {
			const response = await fetch(HOME_TEXT_API);
			if (response.ok) newer = cleanTelescope(((await response.json()) as { text?: unknown }).text);
		} catch { /* The text from the build stays. */ }
	});
</script>

<!-- The homepage's telescopic text as Casey last saved it, with a way to its editor for the signed-in owner (or `?owner=demo` off production). -->
<TelescopicText source={newer ?? source} localHref={wikiHref} />
{#if mode !== 'off'}<p class="edit"><Button size="sm" icon="pencil" href={mode === 'demo' ? `${HOME_TEXT_EDIT}?owner=demo` : HOME_TEXT_EDIT}>Edit</Button></p>{/if}

<style>
	.edit {
		display: flex;
		margin: var(--space-4) 0 0;
	}
</style>
