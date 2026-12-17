<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import PostIndex from './PostIndex.svelte';
	import DraftMenu from './DraftMenu.svelte';
	import { DEMO_DRAFTS, type IndexItem } from '$lib/post-index';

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

<Story name="Searched" args={{ items: posts, label: 'Posts', filters: true, years: true, query: 'indieweb' }} />
