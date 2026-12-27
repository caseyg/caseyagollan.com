<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SeriesOutliner from './SeriesOutliner.svelte';
	import { SAMPLE_EVERY_SERIES, SAMPLE_POOL, SAMPLE_SERIES } from './tag-series-samples';

	const { Story } = defineMeta({ title: 'Posts/SeriesOutliner', component: SeriesOutliner, tags: ['!autodocs'] });
	const LONG = [
		{ ref: '/2026/12/26/long/', title: 'Thinking out loud about Daylight Computer, e-ink, paper, and everything else there is to read and write on in the sun', href: '/2026/12/26/long/', depth: 0 },
		{ ref: 'draft:l1', title: 'A draft whose working title went on well past the point where a title should have stopped', href: '/new/article/?draft=l1', depth: 3, draft: true },
		{ ref: '/tags/otso/', title: '#otso', href: '/tags/otso/', depth: 1, related: true },
		{ ref: '', title: 'Words that will be a draft once this is saved', depth: 2 }
	];
</script>

<!-- One series. Tab and Shift+Tab nest, Option+arrows or a drag by the dot move a line with all under it, [[ finds posts and drafts, # tags; plain words offer the drafts they match and otherwise become one on saving. The link button marks a line related. -->
<Story name="One series" asChild>
	<SeriesOutliner lines={SAMPLE_SERIES} pool={SAMPLE_POOL} tag="Making a website" />
</Story>

<!-- Every series in one document, each under its name; “# ” starts another. -->
<Story name="Every series" asChild>
	<SeriesOutliner lines={SAMPLE_EVERY_SERIES} pool={SAMPLE_POOL} label="Series" />
</Story>

<!-- Nothing on it yet. -->
<Story name="Empty" asChild>
	<SeriesOutliner lines={[]} pool={SAMPLE_POOL} tag="Making a website" />
</Story>

<!-- Long titles wrap under themselves; a related line's mark is a corner, words not yet a draft an open dot. -->
<Story name="Long titles" asChild>
	<SeriesOutliner lines={LONG} pool={SAMPLE_POOL} tag="Making a website" />
</Story>
