<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import TagEditor from './TagEditor.svelte';

	const { Story } = defineMeta({ title: 'Site/TagEditor', component: TagEditor, tags: ['!autodocs'], parameters: { docs: { story: { height: '640px' } } } });
</script>

<script lang="ts">
	import { cleanTagTree, withEveryTag } from '$lib/tag-tree';

	const uses = {
		indieweb: { posts: 19, drafts: 1 },
		micropub: { posts: 6, drafts: 0 },
		webmention: { posts: 4, drafts: 2 },
		changelog: { posts: 7, drafts: 1 },
		teaching: { posts: 12, drafts: 0 },
		otso: { posts: 0, drafts: 3 },
		g9x: { posts: 1030, drafts: 0 }
	};
	const names = { indieweb: 'IndieWeb', micropub: 'Micropub', webmention: 'Webmention', changelog: 'changelog', teaching: 'Teaching', otso: 'otso', g9x: 'g9x' };
	const organized = cleanTagTree({
		tags: [
			{ name: 'IndieWeb', depth: 0, description: 'Building my own corner of the web.' },
			{ name: 'Micropub', depth: 1 },
			{ name: 'Webmention', depth: 1, description: 'Replies, likes and reposts that come back.' },
			{ name: 'Teaching', depth: 0 }
		],
		hidden: ['g9x']
	});

	let tree = $state(withEveryTag(organized, uses, names));
	let fresh = $state(withEveryTag(cleanTagTree({}), uses, names));
	let picked = $state(withEveryTag(organized, uses, names));
	let merging = $state(withEveryTag(organized, uses, names));
</script>

<!-- Organized tags first, then every other tag the posts and drafts use. A drafts count shows beside tags drafts carry; otso is used only by drafts. -->
<Story asChild name="Organized">
	<TagEditor bind:value={tree} {uses} {names} pages={['indieweb', 'micropub', 'webmention', 'changelog', 'teaching', 'g9x']} />
</Story>

<Story asChild name="Nothing organized yet">
	<TagEditor bind:value={fresh} {uses} {names} />
</Story>

<!-- A tag chosen: its name, description, whether it shows in menus. -->
<Story asChild name="A tag chosen">
	<TagEditor bind:value={picked} {uses} {names} initial="webmention" pages={['webmention']} />
</Story>

<!-- Option-click picks tags to merge: the most used is the one they become, unless another is chosen. Merging rewrites the posts too when it is saved. -->
<Story asChild name="Merging tags">
	<TagEditor bind:value={merging} {uses} {names} initialPicked={['indieweb', 'webmention', 'otso']} />
</Story>
