<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import CompareBars from './CompareBars.svelte';

	const { Story } = defineMeta({ title: 'Primitives/CompareBars', component: CompareBars, tags: ['!autodocs'] });
	const rows = [
		{ label: 'Posts', now: 51, then: 20 },
		{ label: 'Days with a post', now: 23, then: 21 },
		{ label: 'Words', now: 1236, then: 316 },
		{ label: 'Replies', now: 10, then: 14 },
		{ label: 'Quotes', now: 3, then: 0 },
		{ label: 'Likes', now: 40, then: 400 },
		{ label: 'Reposts', now: 12, then: 12 }
	];
</script>

<!-- Measures set against an earlier stretch: right of the line for more, left for less, by how many times. -->
<Story name="Against last year" args={{ label: 'This year against last', nowLabel: '2026', thenLabel: '2025', rows }} />
<Story name="Rows that go somewhere" args={{ label: 'This year against last', nowLabel: '2026', thenLabel: '2025', rows: rows.map((row) => ({ ...row, href: '#2026' })), onpick: (row: number) => console.log(row) }} />
<Story name="Nothing before" args={{ label: 'This year against last', nowLabel: '2026', thenLabel: '2025', rows: rows.map((row) => ({ ...row, then: 0 })) }} />
<Story asChild name="Phone width">
	<div style="width:20rem"><CompareBars label="This year against last" nowLabel="2026" thenLabel="2025" {rows} /></div>
</Story>
