<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import PostStats from './PostStats.svelte';
	import { SAMPLE_NOW, samplePeople, sampleStats } from '$lib/storybook/post-stats';

	const { Story } = defineMeta({ title: 'Posts/PostStats', component: PostStats, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });
	const data = sampleStats();
</script>

<!--
	/posts/stats/: the posts as numbers. Everything is worked out in the browser from one small entry
	per public post, so the spans of time count back from today. The owner alone also gets drafts and
	the sending queue (`unpublished`), which the live page reads from the owner-only endpoints.
-->
<Story asChild name="Visitor">
	<div style="padding:var(--space-5)"><PostStats {data} now={SAMPLE_NOW} /></div>
</Story>
<!-- Accounts the owner grouped are one row of People, which opens to show each. -->
<Story asChild name="People grouped">
	<div style="padding:var(--space-5)"><PostStats {data} now={SAMPLE_NOW} people={samplePeople()} /></div>
</Story>
<Story asChild name="Owner">
	<div style="padding:var(--space-5)"><PostStats {data} now={SAMPLE_NOW} unpublished={{ drafts: 7, onHill: 4, queued: 2 }} /></div>
</Story>
<Story asChild name="Owner where nothing is sent">
	<div style="padding:var(--space-5)"><PostStats {data} now={SAMPLE_NOW} unpublished={{ drafts: 7, onHill: 4 }} /></div>
</Story>
<Story asChild name="No posts">
	<div style="padding:var(--space-5)"><PostStats data={{ entries: [], tagNames: {}, people: {} }} now={SAMPLE_NOW} /></div>
</Story>
<Story asChild name="Phone width">
	<div style="width:22.5rem;padding:var(--space-4)"><PostStats {data} now={SAMPLE_NOW} /></div>
</Story>
