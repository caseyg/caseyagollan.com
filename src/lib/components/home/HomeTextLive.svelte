<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { ContextArea } from '$lib/components/ui';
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

<!-- The homepage's telescopic text as Casey last saved it. A right-click, or a held finger, takes the signed-in owner (or `?owner=demo` off production) to its editor. -->
<ContextArea enabled={mode !== 'off'} items={[{ value: 'edit', label: 'Edit text', icon: 'pencil' }]} onAction={() => goto(mode === 'demo' ? `${HOME_TEXT_EDIT}?owner=demo` : HOME_TEXT_EDIT)}>
	<TelescopicText source={newer ?? source} localHref={wikiHref} />
</ContextArea>
