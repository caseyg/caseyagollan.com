<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ComposerSidebar from './ComposerSidebar.svelte';
	import { SAMPLE_POOL, SAMPLE_SERIES } from '../posts/tag-series-samples';
	import type { PinnedPost } from '$lib/composer-pins';

	const example: PinnedPost = {
		href: '/2026/12/17/how-i-am-writing-why-i-am-posting/',
		title: 'How I am writing/why I am posting',
		text: 'Another meta post, continuing on from "I am intending to do a bit more posting". Just some word vomit...the sort of hand-wringing my brain is demanding before letting me have a couple of other thoughts: How I am writing ...a stream of consciousness ...not "unfinished"! This IS it.'
	};
	const untitled: PinnedPost = { href: '/2026/12/20/a-note/', title: '', text: 'A note with no title and a picture.', photos: [{ url: '/author-avatar.webp', alt: 'Casey' }] };
	const posts = [example, { href: '/2026/12/06/stealing-fonts-from-ai-labs/', title: 'Stealing fonts from AI labs' }, { href: '/2026/12/26/thinking-out-loud/', title: 'Thinking out loud about e-ink' }].map(({ href, title }) => ({ value: href, label: title, address: `https://caseyagollan.com${href}` }));
	const series = [{ tag: 'Making a website', lines: SAMPLE_SERIES }, { tag: 'e-ink', lines: SAMPLE_SERIES.slice(0, 2) }];
	const pool = [...SAMPLE_SERIES.filter((line) => line.draft).map(({ ref, title, href }) => ({ ref, title, href, draft: true, kind: 'draft' as const })), ...SAMPLE_POOL, ...series.map(({ tag }) => ({ ref: `/tags/${tag.toLowerCase()}/`, title: `#${tag}`, href: `/tags/${tag.toLowerCase()}/`, kind: 'series' as const })).filter((one) => !SAMPLE_POOL.some((other) => other.ref === one.ref))];
	const { Story } = defineMeta({ title: 'Composer/ComposerSidebar', component: ComposerSidebar, tags: ['!autodocs'] });
</script>

{#snippet column(args: import('svelte').ComponentProps<typeof ComposerSidebar>)}
	<div style="display: flex; flex-direction: column; gap: var(--space-6); max-width: 17rem;"><ComposerSidebar {...args} /></div>
{/snippet}

<!-- A draft on a series' outline, marked where it sits; + pins another post, found by its words or its address. The pencil edits the series in place; the + beside it adds the draft to another. -->
<Story name="In a series" args={{ current: 'draft:a2', demo: { pins: [example], series, posts, pool } }} template={column} />
<!-- A draft carrying a series' tag that isn't on its outline yet, and a note pinned beside the example. -->
<Story name="Carrying the tag" args={{ current: 'draft:zz', tags: ['e-ink'], demo: { pins: [example, untitled], series, posts, pool } }} template={column} />
<Story name="Two series" args={{ current: 'draft:a1', demo: { pins: [example], series, posts, pool } }} template={column} />
<Story name="Nothing pinned, no series" args={{ demo: { pins: [], series, posts, pool } }} template={column} />
