<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import MarkdownSource from './MarkdownSource.svelte';

	const { Story } = defineMeta({ title: 'Composer/MarkdownSource', component: MarkdownSource, tags: ['!autodocs'] });
</script>

<script lang="ts">
	import { Notice } from '$lib/components/ui';

	let plain = $state('A note written as Markdown source, with *emphasis* and a [link](https://example.com/).');
	let taking = $state('A paragraph before.\n\nDrop a picture here, or paste one.\n\nA paragraph after.');
	let failing = $state('The upload is refused here.');
	let failure = $state('');
	let attached = $state<string[]>([]);
	let caption = $state('A caption');
	// Stands in for the site's media: answers with the picture's address after a moment.
	const upload = (file: File) => new Promise<string>(resolve => setTimeout(() => resolve(`https://files.example/${encodeURIComponent(file.name)}`), 1500));
	const refuse = () => new Promise<string>((_, reject) => setTimeout(() => reject(new Error('The file is too large.')), 800));
</script>

<Story asChild name="Source">
	<MarkdownSource bind:value={plain} label="Content" mono />
</Story>

<!-- A picture dropped on the text or pasted into it goes in where it lands: a line says it is uploading, then becomes the Markdown image. -->
<Story asChild name="Taking pictures">
	<MarkdownSource bind:value={taking} label="Content" mono rows={8} {upload} />
</Story>

<Story asChild name="An article">
	<MarkdownSource bind:value={taking} label="Content" long placeholder="Tell your story…" {upload} />
</Story>

<!-- A refused upload leaves the text as it was and says why. -->
<Story asChild name="Upload refused">
	{#if failure}<Notice tone="error">{failure}</Notice>{/if}
	<MarkdownSource bind:value={failing} label="Content" mono upload={refuse} onerror={message => { failure = message; }} />
</Story>

<!-- A photo post holds its photos outside its text, so dropped pictures are handed over instead. -->
<Story asChild name="Photo post">
	<MarkdownSource bind:value={caption} label="Content" attach={files => { attached = [...attached, ...files.map(file => file.name)]; }} />
	<p>{attached.join(', ')}</p>
</Story>
