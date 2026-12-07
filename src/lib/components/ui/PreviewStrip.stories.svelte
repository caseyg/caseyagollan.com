<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import PreviewStrip from './PreviewStrip.svelte';
	import MiniPost from './MiniPost.svelte';
	import Thumbnail from './Thumbnail.svelte';

	const { Story } = defineMeta({ title: 'Primitives/PreviewStrip', component: PreviewStrip, tags: ['!autodocs'] });

	const pic = (seed: string) => `https://picsum.photos/seed/${seed}/240/240`;
	const posts = [
		'I wrote about "Stealing fonts from AI labs" and what an authorship mark could look like.',
		'In a world of "Claudisms" and textual sameness, I’ve found myself wanting a typographic voice.',
		'To an AI lab, the origin of any given combination of words is a question of attribution.',
		'Do you know what I mean? It’s not surprising in a time when everything reads the same.',
		'Part of me is happy for the typographers.'
	];
</script>

<!-- Tiny post cards: where each lives, a few lines of text, and its photos. -->
<Story asChild name="Posts">
	<div style="max-width: 32rem">
		<PreviewStrip label="Bluesky">
			{#each posts as text, index (index)}
				<MiniPost {text} meta="bsky.app · {index + 1}/{posts.length}" href="https://bsky.app/" photos={index % 2 ? [] : [{ url: pic(`p${index}`) }, { url: pic(`q${index}`) }]} onremove={() => {}} />
			{/each}
		</PreviewStrip>
	</div>
</Story>

<Story asChild name="Photos">
	<div style="max-width: 20rem">
		<PreviewStrip label="Photos">
			{#each Array.from({ length: 12 }, (_, index) => index) as index (index)}<Thumbnail src={pic(`t${index}`)} href={pic(`t${index}`)} alt="Photo {index + 1}" />{/each}
		</PreviewStrip>
	</div>
</Story>

<Story asChild name="One post">
	<MiniPost text={posts[0]} meta="social.coop · 1/5" href="https://social.coop/" photos={[{ url: pic('one') }]} />
</Story>
