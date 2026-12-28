<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import StatTable from './StatTable.svelte';

	const { Story } = defineMeta({ title: 'Primitives/StatTable', component: StatTable, tags: ['!autodocs'] });
	const rows = [
		{ label: 'Posts', values: ['9', '74', '216'] },
		{ label: 'In reply', indent: true, values: ['3', '21', '74'] },
		{ label: 'Words', gap: true, values: ['1,204', '9,880', '21,405'] },
		{ label: 'Words per post', values: ['134', '134', '99'] },
		{ label: 'With pictures ÷ posts', gap: true, values: ['22%', '31%', '27%'] },
		{ label: 'Likes', gap: true, values: ['29', '438', '981'] }
	];
</script>

<!-- Figures compared across spans of time, as at the head of /posts/data/. `indent` marks a part of the row above, `gap` starts a group. -->
<Story name="Across spans of time" args={{ label: 'Stats', columns: ['30 days', '1 year', 'All time'], rows }} />
<Story name="Single figures" args={{ label: 'Unpublished', rows: [{ label: 'Drafts', values: ['7'] }, { label: 'On the hill chart', indent: true, values: ['4'] }, { label: 'Waiting to be sent', values: ['0'] }] }} />
<Story name="Nothing to count" args={{ label: 'Stats', columns: ['30 days', '1 year', 'All time'], rows: [{ label: 'Posts', values: ['0', '0', '0'] }, { label: 'Words per post', values: ['–', '–', '–'] }] }} />
<Story name="Words that go somewhere" args={{ label: 'Words', rows: [{ label: 'New this year', values: [''] }, { label: 'garden, zine, printer', words: ['garden', 'zine', 'printer'], indent: true, values: [''] }], wordHref: (word: string) => `#${word}` }} />
<Story name="Labels that go somewhere" args={{ label: 'Voice', rows: [{ label: 'Questions asked', href: '#questions', values: ['30'] }, { label: 'Asides (in parentheses)', href: '#asides', values: ['57'] }] }} />
<Story asChild name="Narrow">
	<div style="width:17rem"><StatTable label="Stats" columns={['30 days', '1 year', 'All time']} {rows} /></div>
</Story>
