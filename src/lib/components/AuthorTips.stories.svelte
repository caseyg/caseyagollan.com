<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import AuthorTips from './AuthorTips.svelte';
	import PostContent from './posts/PostContent.svelte';

	const { Story } = defineMeta({ title: 'Site/AuthorTips', component: AuthorTips, tags: ['!autodocs'] });
</script>

<!-- Words an AI wrote are a little out of focus until pointed at, focused or tapped; then they are sharp and a tip says which AI. A tap keeps them sharp. -->
<Story asChild name="Over a post">
	<AuthorTips />
	<PostContent content={'I wrote this sentence myself. <ai by="Claude Fable 5.2">Claude wrote this one, and it runs on long enough to wrap onto a second line of the paragraph so the tip has a line to choose.</ai> <ai by="gpt-5">ChatGPT wrote this.</ai> <ai>And a model nobody named wrote this.</ai>\n\n<ai by="Gemini">\n\nA whole paragraph from Gemini.\n\n</ai>\n\nThe last word is mine.'} />
</Story>
