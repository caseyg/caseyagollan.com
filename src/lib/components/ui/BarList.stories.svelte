<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import BarList from './BarList.svelte';

	const { Story } = defineMeta({ title: 'Primitives/BarList', component: BarList, tags: ['!autodocs'] });
	const rows = [
		{ label: 'Cooperatives can do things that don’t scale', href: '/2026/12/05/cooperatives/', icon: '📄', note: '2026-12-05', value: 1840 },
		{ label: 'Rejection of the AI slop aesthetic', href: '/2025/09/29/rejection/', icon: '📄', note: '2025-09-29', value: 1210 },
		{ label: 'A note with a title long enough that it has to be cut short where the column ends', href: '/2026/11/14/note/', icon: '📝', note: '2026-11-14', value: 96 },
		{ label: 'This is a test', icon: '📝', note: '2026-12-05', value: 4 }
	];
</script>

<!-- Named things with one figure each, drawn as a bar too: the longest and latest posts on /posts/data/. -->
<Story name="Posts by words" args={{ label: 'Longest posts by words', unit: 'words', rows }} />
<Story name="Without notes or icons" args={{ label: 'Tags', rows: rows.map(({ label, value }) => ({ label, value })) }} />
<Story name="Rows picked in place" args={{ label: 'Tags', rows: rows.map(({ label, value }) => ({ label, value, href: `#${label}` })), onpick: (row: number) => console.log(row) }} />
<Story name="Empty" args={{ label: 'Longest posts by words', rows: [] }} />
<Story asChild name="Narrow">
	<div style="width:18rem"><BarList label="Longest posts by words" unit="words" {rows} /></div>
</Story>
