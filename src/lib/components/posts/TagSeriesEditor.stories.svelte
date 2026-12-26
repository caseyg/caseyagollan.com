<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import TagSeriesEditor from './TagSeriesEditor.svelte';
	import TagSeriesLive from './TagSeriesLive.svelte';
	import { SAMPLE_CANDIDATES, SAMPLE_SERIES } from './tag-series-samples';

	const { Story } = defineMeta({ title: 'Posts/TagSeriesEditor', component: TagSeriesEditor, tags: ['!autodocs'] });
</script>

<script lang="ts">
	let lines = $state(SAMPLE_SERIES);
	let none = $state<typeof SAMPLE_SERIES>([]);
</script>

<!-- The owner arranges a tag's outline in place: drag a line by its grip up, down or sideways to nest it; ✕ takes it off; Add puts on drafts, tags and posts carrying the tag. -->
<Story name="Arranging">
	<TagSeriesEditor {lines} candidates={SAMPLE_CANDIDATES} onlines={(next) => (lines = next)} />
</Story>

<!-- No outline yet: only Add. -->
<Story name="Empty">
	<TagSeriesEditor lines={none} candidates={SAMPLE_CANDIDATES} onlines={(next) => (none = next)} />
</Story>

<!-- On a tag's page for the owner: the outline as visitors see it, with Arrange; Done saves. -->
<Story name="On the tag page">
	<TagSeriesLive tag="Making a website" lines={SAMPLE_SERIES} demo demoCandidates={SAMPLE_CANDIDATES} />
</Story>
