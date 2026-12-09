<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import TagsField from './TagsField.svelte';

	const { Story } = defineMeta({ title: 'Primitives/TagsField', component: TagsField, tags: ['!autodocs'], parameters: { docs: { story: { height: '360px' } } } });

	const SITE_TAGS = ['indieweb', 'design', 'art', 'books', 'webmention', 'web', 'micropub', 'ai', 'activism', 'archives', 'bluesky', 'mastodon', 'svelte', 'typography', 'writing'];
</script>

<script lang="ts">
	let empty = $state<string[]>([]);
	let some = $state(['indieweb', 'design']);
	let many = $state(['indieweb', 'design', 'typography', 'a much longer tag than usual', 'books', 'web', 'micropub', 'archives']);
</script>

<!-- The composer's tags: typing suggests the site's tags, most used first; Enter or a press takes one, a comma or leaving takes the text as typed, Backspace in the empty field takes the last chip off. -->
<Story asChild name="Empty">
	<div class="frame"><TagsField label="Tags" icon="hash" bind:value={empty} suggestions={SITE_TAGS} placeholder="Add tags" /></div>
</Story>

<Story asChild name="With tags">
	<div class="frame"><TagsField label="Tags" icon="hash" bind:value={some} suggestions={SITE_TAGS} placeholder="Add tags" /></div>
</Story>

<!-- Chips wrap onto more lines. -->
<Story asChild name="Many tags">
	<div class="frame narrow"><TagsField label="Tags" icon="hash" bind:value={many} suggestions={SITE_TAGS} placeholder="Add tags" /></div>
</Story>

<!-- No suggestions (the site's tags not loaded yet): a typed tag is offered as itself. -->
<Story asChild name="No suggestions">
	<div class="frame"><TagsField label="Tags" icon="hash" placeholder="Add tags" /></div>
</Story>

<style>
	.frame { max-width: 40rem; padding: var(--space-4); }
	.narrow { max-width: 20rem; }
</style>
