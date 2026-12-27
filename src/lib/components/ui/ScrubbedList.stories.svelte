<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import { yearRows } from '$lib/year-rows';
	import ScrubbedList from './ScrubbedList.svelte';

	const { Story } = defineMeta({ title: 'Primitives/ScrubbedList', component: ScrubbedList, tags: ['!autodocs'] });

	/** A line every four days, back from the end of 2026. */
	const dates = Array.from({ length: 1500 }, (_, i) => new Date(Date.UTC(2026, 11, 26 - i * 4)).toISOString().slice(0, 10));
	const lined = yearRows(dates, { head: 60, item: () => 60 });
</script>

<!-- Under a heading per year, with the scrubber down the right edge of the window. -->
<Story asChild name="By year">
	<ScrubbedList sizes={lined.sizes} heads={lined.heads} months={lined.months}>
		{#snippet row(i)}
			{@const { year, item } = lined.rows[i]}
			{#if year}
				<h2 style="position: sticky; top: 0; margin: var(--space-3) 0; background: var(--bg-primary)">{year}</h2>
			{:else}
				<p style="margin: 0; padding: var(--space-3) 0; border-bottom: 1px solid var(--border)">{dates[item]}. {'Some words. '.repeat((item * 7) % 40)}</p>
			{/if}
		{/snippet}
	</ScrubbedList>
</Story>
