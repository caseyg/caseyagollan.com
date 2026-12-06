<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SyndicatedCopies from '$lib/storybook/SyndicatedCopies.svelte';

	const { Story } = defineMeta({ title: 'Posts/Syndicated copies', component: SyndicatedCopies, tags: ['!autodocs'] });
	const front = '---\ndate: 2026-12-06\n---\n';
</script>

<!-- A post with an AI's words, as it leaves the site: Bluesky has no label for it, so the text opens with the warning; Mastodon carries it as the content warning; a feed item closes with the AI Attribution statement, since readers drop the marks. -->
<Story name="Partly an AI's" args={{ markdown: `${front}I wrote this sentence myself. <ai by="Claude Fable 5.2">Claude wrote this one.</ai> <ai by="gpt-5">ChatGPT wrote this.</ai> The last word is mine.` }} />

<!-- Every word marked, and no model named. -->
<Story name="All an AI's" args={{ markdown: `${front}<ai>\n\nA whole post from a model nobody named.\n\n</ai>` }} />

<!-- A statement written on the post is the one the feed carries; the warning still comes from the marks. -->
<Story name="With a written statement" args={{ markdown: `---\ndate: 2026-12-06\nai-attribution: AIA Ph Se Ce Hin R Claude Fable 5.2 v1.0\n---\nMine, tidied up. <ai by="Claude Fable 5.2">And one sentence of its own.</ai>` }} />

<!-- All the writer's: nothing is added anywhere. -->
<Story name="No AI" args={{ markdown: `${front}Every word of this is mine.` }} />
