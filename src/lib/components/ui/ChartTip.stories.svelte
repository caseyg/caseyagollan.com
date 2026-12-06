<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ChartTip from './ChartTip.svelte';

	const { Story } = defineMeta({ title: 'Primitives/ChartTip', component: ChartTip, tags: ['!autodocs'] });
	const items = [
		{ icon: '📄', text: 'Cooperatives can do things that don’t scale' },
		{ icon: '📝', text: 'A note that begins with a few of its own words and runs on well past where the tip ends' },
		{ icon: '💬', text: 'I also like the personal writing' }
	];
</script>

<!-- What `BarChart` and `TimeStrip` say about the bar or mark pointed at. They place it; here it stands by itself. -->
<Story name="Posts named" args={{ title: 'December 2026', items, more: 27 }} />
<Story name="Only a count" args={{ title: 'March 2024', more: 12 }} />
<Story name="A title alone" args={{ title: 'March 2024' }} />
<Story asChild name="Lists under their figures">
	<ChartTip title="December 2026" groups={[{ items, more: 6 }, { items: items.slice(0, 1), more: 25 }]}>
		{#snippet figure(at: number)}
			<span style="display:flex;justify-content:space-between;gap:var(--space-4)"><span>{['My posts', 'Likes and reposts'][at]}</span><span>{[9, 26][at]}</span></span>
		{/snippet}
	</ChartTip>
</Story>
<Story asChild name="With figures">
	<ChartTip title="December 2026" {items} more={27}>
		<span style="display:flex;justify-content:space-between;gap:var(--space-4)"><span>My posts</span><span>30</span></span>
	</ChartTip>
</Story>
