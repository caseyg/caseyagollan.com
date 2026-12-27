<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import LineList from './LineList.svelte';

	const { Story } = defineMeta({ title: 'Primitives/LineList', component: LineList, tags: ['!autodocs'] });
	const lines = [
		{ text: 'Is anybody keeping a zine library in their building?', href: '#' },
		{ text: 'What would a syllabus look like if the neighbors wrote it??', href: '#' },
		{ text: 'Who is this bookshelf for, a year from now, when nobody remembers why these were together, or who lent which one to whom, or whether the shelf was ever meant to be read in order at all, and does it matter if the answer is nobody?', href: '#' }
	];
</script>

<!-- Sentences as a list, each linking to where it was said; a long one is cut at three lines. -->
<Story asChild name="Linked"><div style="max-width:24rem"><LineList label="Questions" {lines} /></div></Story>
<Story asChild name="Plain"><div style="max-width:24rem"><LineList label="Questions" lines={lines.map(({ text }) => ({ text }))} /></div></Story>
<Story asChild name="Empty"><LineList label="Questions" lines={[]} /></Story>
