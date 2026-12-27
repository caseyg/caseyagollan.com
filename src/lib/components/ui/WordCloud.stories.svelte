<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import WordCloud from './WordCloud.svelte';
	import { sampleStats } from '$lib/storybook/post-stats';

	const { Story } = defineMeta({ title: 'Primitives/WordCloud', component: WordCloud, tags: ['!autodocs'] });
	const words = sampleStats().words!['2026'].top.map(([text, count]) => ({ text, count }));
</script>

<!-- Words as large as they were used, the most used in the middle. -->
<Story name="Words of a year" args={{ label: 'Words used most', words }} />
<Story name="A few words" args={{ label: 'Words used most', words: words.slice(0, 4) }} />
<Story name="All the same" args={{ label: 'Words used most', words: words.slice(0, 6).map((word) => ({ ...word, count: 2 })) }} />
<Story name="Linked" args={{ label: 'Words used most', words: words.slice(0, 12).map((word) => ({ ...word, href: `#${word.text}` })) }} />
<Story name="Picked in place" args={{ label: 'Words used most', words: words.slice(0, 12).map((word) => ({ ...word, href: `#${word.text}` })), onpick: (text: string) => console.log(text) }} />
<Story asChild name="Phone width">
	<div style="width:20rem"><WordCloud label="Words used most" {words} /></div>
</Story>
