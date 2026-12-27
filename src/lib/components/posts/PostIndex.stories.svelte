<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import PostIndex from './PostIndex.svelte';
	import CombineDrafts from './CombineDrafts.svelte';
	import DraftMenu from './DraftMenu.svelte';
	import { DEMO_DRAFTS, DEMO_SERIES, type IndexItem } from '$lib/post-index';

	const { Story } = defineMeta({ title: 'Posts/PostIndex', component: PostIndex, tags: ['!autodocs'] });

	const posts: IndexItem[] = [
		{ key: '1', href: '#', kind: 'article', title: '2026-12-06 Changelog', date: '2026-12-06', tags: ['changelog'] },
		{ key: '2', href: '#', kind: 'note', title: 'Question for #indieweb folks who POSSE: how do you handle replies?', date: '2026-12-04', tags: ['indieweb'] },
		{ key: '3', href: '#', kind: 'like', title: 'Ana Rodrigues: A small web is a kind web', date: '2026-12-03' },
		{ key: '4', href: '#', kind: 'photo', title: 'Photo', date: '2026-11-29' },
		{ key: '5', href: '#', kind: 'repost', title: 'Robin Sloan: Fish, a tap essay', date: '2026-11-21' },
		{ key: '6', href: '#', kind: 'bookmark', title: 'indieweb.org/Micropub-extensions', date: '2026-10-02', tags: ['indieweb', 'micropub'] },
		{ key: '7', href: '#', kind: 'article', title: 'Testing iA Writer as a Micropub client', date: '2025-09-07', tags: ['indieweb'] },
		{ key: '8', href: '#', kind: 'note', title: 'Our priority now is to make sure the heart of this co-op is a mutually trusting group', date: '2025-03-14', tags: ['cooperative'] },
		{ key: '9', href: '#', kind: 'reply', title: 'Agreed, and the same goes for the reading group', date: '2018-06-24', tags: ['readinggroup'] }
	];
</script>

<script lang="ts">
	let ordered = $state(DEMO_DRAFTS);
	let combining = $state<CombineDrafts>();
</script>

<!-- /posts: every post, a line each under its year, with a search field and a chip per type. "#indieweb" searches tags. -->
<Story name="Posts" args={{ items: posts, label: 'Posts', filters: true, years: true }} />

<!-- /posts/edit/: every draft, wherever it is kept, in the order chosen, with ⋯ (Change type, Delete) on the composer's own. -->
<Story asChild name="Drafts">
	<PostIndex items={DEMO_DRAFTS} label="Drafts" filters sortable>
		{#snippet action(item)}
			{#if item.draftId}<DraftMenu {item} ondelete={() => {}} onmove={() => {}} />{/if}
		{/snippet}
	</PostIndex>
</Story>

 <!-- /posts/edit/ with the drafts hub: "Your own order" drags a draft by its grip (or Space on the grip, then arrows), as the Otso apps order them; the pull request's draft has no place to keep and stays put. Dropped onto the middle of another draft, a draft asks to be combined with it. Tag chips list only drafts with every tag picked. -->
<Story asChild name="Drafts in your own order">
	<PostIndex items={ordered} label="Drafts" filters tagFilter sortable order="own" onplace={(positions) => { ordered = ordered.map((item) => (item.draftId && positions[item.draftId] !== undefined ? { ...item, position: positions[item.draftId] } : item)); }} oncombine={(from, into) => void combining?.ask(from, into)}>
		{#snippet action(item)}
			{#if item.draftId}<DraftMenu {item} ondelete={() => {}} onmove={() => {}} />{/if}
		{/snippet}
	</PostIndex>
	<CombineDrafts bind:this={combining} csrf="" sample={{}} oncombined={(item, into, from) => { ordered = ordered.flatMap((one) => (one.key === into.key ? [item] : one.key === from.key ? [] : [one])); }} />
</Story>

<!-- Drafts in a series stand under its name, in its outline's order, one in two series under both. Their grips only drop them onto another draft; the drafts in no series are dragged as ever, never in among the series. -->
<Story asChild name="Your own order with series">
	<PostIndex items={ordered} label="Drafts" filters tagFilter sortable order="own" series={DEMO_SERIES} onplace={(positions) => { ordered = ordered.map((item) => (item.draftId && positions[item.draftId] !== undefined ? { ...item, position: positions[item.draftId] } : item)); }} oncombine={(from, into) => void combining?.ask(from, into)}>
		{#snippet action(item)}
			{#if item.draftId}<DraftMenu {item} ondelete={() => {}} onmove={() => {}} />{/if}
		{/snippet}
	</PostIndex>
	<CombineDrafts bind:this={combining} csrf="" sample={{}} oncombined={(item, into, from) => { ordered = ordered.flatMap((one) => (one.key === into.key ? [item] : one.key === from.key ? [] : [one])); }} />
</Story>

<Story asChild name="Drafts by tag">
	<PostIndex items={DEMO_DRAFTS} label="Drafts" filters tagFilter sortable tags={['apps']} />
</Story>

<Story name="Searched" args={{ items: posts, label: 'Posts', filters: true, years: true, query: 'indieweb' }} />
