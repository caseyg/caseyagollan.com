<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import AuthorTips from './AuthorTips.svelte';
	import PostContent from './posts/PostContent.svelte';

	const { Story } = defineMeta({ title: 'Site/AuthorTips', component: AuthorTips, tags: ['!autodocs'] });
</script>

<!-- Words an AI wrote are a little out of focus until pointed at, focused or tapped; then they are sharp and a tip says which AI. A tap keeps them sharp. -->
<Story asChild name="Over a post">
	<PostContent content={'I wrote this sentence myself. <ai by="Claude Fable 5.2">Claude wrote this one, and it runs on long enough to wrap onto a second line of the paragraph so the tip has a line to choose.</ai> <ai by="gpt-5">ChatGPT wrote this.</ai> <ai>And a model nobody named wrote this.</ai>\n\n<ai by="Gemini">\n\nA whole paragraph from Gemini.\n\n</ai>\n\nThe last word is mine.'} />
</Story>

<!-- The tip moves with the pointer down a passage, through the space between its paragraphs. -->
<Story asChild name="Down a passage">
	<PostContent content={'I asked for a summary.\n\n<ai by="Claude Opus 5.6">\n\n## What it found\n\nA first paragraph with a [link](https://example.com/) and **bold words** in it, long enough to run on to a second line of its own.\n\n- One item\n- Another item\n\nA closing paragraph.\n\n</ai>\n\n<ai by="gpt-5">ChatGPT added this.</ai>\n\nThe last word is mine.'} />
</Story>
