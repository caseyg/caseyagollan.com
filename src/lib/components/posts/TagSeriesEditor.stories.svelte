<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import TagSeriesEditor from './TagSeriesEditor.svelte';
	import { SAMPLE_CANDIDATES, SAMPLE_SERIES } from './tag-series-samples';

	const { Story } = defineMeta({ title: 'Posts/TagSeriesEditor', component: TagSeriesEditor, tags: ['!autodocs'] });
</script>

<script lang="ts">
	let lines = $state(SAMPLE_SERIES);
	let none = $state<typeof SAMPLE_SERIES>([]);
</script>

<!-- The owner arranges a tag's outline: drag a line by its grip up, down or sideways to nest it; the link marks it related; ✕ takes it off. The field lists what carries the tag, finds anything else as it is typed, and starts a draft from a title. -->
<Story name="Arranging">
	<TagSeriesEditor {lines} candidates={SAMPLE_CANDIDATES} onlines={(next) => (lines = next)} oncreate={async (title) => ({ ref: `draft:${title}`.replace(/[^\w:.-]/g, '-'), title, draft: true })} />
</Story>

<!-- No outline yet: only the field. -->
<Story name="Empty">
	<TagSeriesEditor lines={none} candidates={SAMPLE_CANDIDATES} onlines={(next) => (none = next)} oncreate={async (title) => ({ ref: `draft:${title}`.replace(/[^\w:.-]/g, '-'), title, draft: true })} />
</Story>

<!-- Starting a draft failed: the error under the field. -->
<Story name="New draft failed">
	<TagSeriesEditor lines={SAMPLE_SERIES} candidates={SAMPLE_CANDIDATES} oncreate={async () => 'The draft wasn’t started. Try again in a moment.'} />
</Story>
