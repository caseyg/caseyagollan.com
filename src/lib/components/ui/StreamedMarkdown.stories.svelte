<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import StreamedMarkdown from './StreamedMarkdown.svelte';

	const { Story } = defineMeta({ title: 'Primitives/StreamedMarkdown', component: StreamedMarkdown, tags: ['!autodocs'] });
</script>

<script lang="ts">
	import { onDestroy } from 'svelte';
	import { Button, Prose } from '$lib/components/ui';

	const WHOLE = 'A caption with **bold words**, a [link to the post](https://caseyagollan.com/posts/) and `code`, arriving in pieces as a model writes them.\n\n- One thing\n- Another, *emphasized*\n';
	let content = $state(WHOLE);
	let timer: ReturnType<typeof setInterval> | undefined;
	onDestroy(() => clearInterval(timer));
	function play() {
		clearInterval(timer);
		content = '';
		timer = setInterval(() => { content = WHOLE.slice(0, content.length + 5); if (content === WHOLE) clearInterval(timer); }, 40);
	}
</script>

<!-- Pieces that stop in the middle of a mark or a link read as they will once they are whole. -->
<Story asChild name="Arriving">
	<div style="max-width: 40rem">
		<p><Button onclick={play}>Play</Button></p>
		<Prose><StreamedMarkdown {content} /></Prose>
	</div>
</Story>
