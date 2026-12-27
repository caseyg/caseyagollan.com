<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SeriesDetails from './SeriesDetails.svelte';

	const { Story } = defineMeta({ title: 'Posts/SeriesDetails', component: SeriesDetails, tags: ['!autodocs'] });
	const SUGGESTIONS = ['technology', 'design', 'e-ink', 'indieweb', 'atmosphere', 'webmention', 'art'];
</script>

<!-- Everything set. -->
<Story name="Filled in" asChild>
	<SeriesDetails tag="indieweb" description="Owning the place you publish from." subtags={['webmention', 'atmosphere']} parent="technology" suggestions={SUGGESTIONS} anchor={{ x: 40, y: 40 }} open />
</Story>

<!-- A new series. -->
<Story name="Empty" asChild>
	<SeriesDetails tag="Gardens" suggestions={SUGGESTIONS} anchor={{ x: 40, y: 40 }} open />
</Story>
