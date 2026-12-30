<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import Button from './Button.svelte';
	import TrimDialog from './TrimDialog.svelte';

	const { Story } = defineMeta({ title: 'Primitives/TrimDialog', component: TrimDialog, tags: ['!autodocs'] });
</script>

<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { Trim } from '$lib/video-trim';

	// Beside the page: the published Storybook sits under /storybook/.
	const original = 'story-talk.mp4';
	let open = $state(false);
	let failing = $state(false);
	let shown = $state(original);
	let from = $state<Trim>();
	const forget = () => { if (shown !== original) URL.revokeObjectURL(shown); };
	const save = (file: File | null, trim: Trim) => {
		forget();
		shown = file ? URL.createObjectURL(file) : original;
		from = trim;
	};
	onDestroy(forget);
</script>

<!-- A short recording with taps before and after the talking. It opens cut to the words; trimming again starts from the last cuts. -->
<Story asChild name="Trim">
	<p><Button icon="scissors" onclick={() => (open = true)}>Trim…</Button></p>
	<!-- svelte-ignore a11y_media_has_caption -->
	<video src={shown} controls playsinline style="max-width: 20rem"></video>
	<TrimDialog bind:open src={original} trim={from} onsave={save} />
</Story>

<!-- When the trimmed video can't be saved the dialog stays open and says why. -->
<Story asChild name="Failed">
	<p><Button icon="scissors" onclick={() => (failing = true)}>Trim…</Button></p>
	<TrimDialog bind:open={failing} src={original} onsave={() => { throw new Error('The upload failed.'); }} />
</Story>
