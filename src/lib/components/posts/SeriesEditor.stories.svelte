<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SeriesEditor from './SeriesEditor.svelte';
	import { SAMPLE_EVERY_SERIES, SAMPLE_POOL } from './tag-series-samples';

	const { Story } = defineMeta({ title: 'Posts/SeriesEditor', component: SeriesEditor, tags: ['!autodocs'] });
	const tree = {
		tags: [
			{ name: 'technology', depth: 0, description: '' },
			{ name: 'Making a website', depth: 1, description: 'Moving off Squarespace, one piece at a time.' },
			{ name: 'Micropub', depth: 2, description: '' },
			{ name: 'e-ink', depth: 1, description: '' }
		],
		hidden: [],
		renamed: {}
	};
</script>

<!-- Every series, each with what its tag says and where it sits; pressing that edits it. -->
<Story name="Flat" asChild>
	<SeriesEditor rows={SAMPLE_EVERY_SERIES} pool={SAMPLE_POOL} {tree} demo keep="series-story" />
</Story>

<!-- Some of them, small, as beside a post being written. -->
<Story name="Part" asChild>
	<div style="max-width: 17rem"><SeriesEditor rows={SAMPLE_EVERY_SERIES.slice(0, 7)} pool={SAMPLE_POOL} {tree} part demo keep="series-story" /></div>
</Story>
