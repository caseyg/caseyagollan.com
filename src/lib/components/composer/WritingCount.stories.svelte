<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import WritingCount from './WritingCount.svelte';
	import ComposerToolbar from './ComposerToolbar.svelte';
	import Button from '../ui/Button.svelte';

	const { Story } = defineMeta({ title: 'Composer/WritingCount', component: WritingCount, tags: ['!autodocs'] });

	const article = Array.from({ length: 40 }, () => 'A paragraph of the post, with [a link](https://example.com/a-long-address) and **some bold words** in it, that goes on for a while.').join('\n\n');
</script>

<!-- At the right end of the composers' bottom toolbar. A click switches words, reading time, nothing; the choice is remembered. -->
<Story asChild name="In the toolbar">
	<div style="max-width: 40rem">
		<ComposerToolbar>
			<Button variant="icon" icon="image" label="Add images" />
			<Button variant="icon" icon="sliders" label="Format" />
			{#snippet end()}<WritingCount text={article} />{/snippet}
		</ComposerToolbar>
	</div>
</Story>

<Story asChild name="Words">
	<WritingCount text={article} mode="words" />
</Story>

<Story asChild name="Reading time">
	<WritingCount text={article} mode="time" />
</Story>

<Story asChild name="Blank">
	<WritingCount text={article} mode="off" />
</Story>

<!-- With Bluesky or Mastodon on for a short post the count is characters against the network's limit. -->
<Story asChild name="Network limit">
	<WritingCount text="Short note going to Bluesky too." limit={300} />
</Story>

<Story asChild name="Over the limit">
	<WritingCount text={article.slice(0, 340)} limit={300} />
</Story>
