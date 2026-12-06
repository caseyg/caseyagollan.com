<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import GraphEditPane from './GraphEditPane.svelte';

	// The homepage graph edited in its own place: the editor with Save and Cancel in its corner.
	const { Story } = defineMeta({ title: 'Site/GraphEditPane', component: GraphEditPane, parameters: { layout: 'fullscreen' } });
</script>

<script lang="ts">
	import { emptyCuration } from '$lib/graph-curation';

	const SMALL = `- Work
  - IBM
  - Management
- Research
  - Knowledge management
- Art
`;
	let curation = $state(emptyCuration());
	let pinned = $state({ ...emptyCuration(), pinned: { Research: [{ url: 'https://obsidian.md/', title: 'Obsidian', page_age: null, cited_text: 'Sharpen your thinking.' }] } });
</script>

<Story asChild name="Nothing changed">
	<div style="height: 80dvh"><GraphEditPane markdown={SMALL} mode="demo" bind:curation /></div>
</Story>

<Story asChild name="With a pinned link to save">
	<div style="height: 80dvh"><GraphEditPane markdown={SMALL} mode="demo" bind:curation={pinned} focus="Research" /></div>
</Story>

<Story asChild name="Phone" globals={{ viewport: { value: 'mobile1' } }}>
	<div style="height: 55dvh"><GraphEditPane markdown={SMALL} mode="demo" bind:curation /></div>
</Story>
