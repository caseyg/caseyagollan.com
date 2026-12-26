<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import VersionScrubber from './VersionScrubber.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import { articleVersions } from '$lib/storybook/fixtures';

	const { Story } = defineMeta({ title: 'Posts/VersionScrubber', component: VersionScrubber, tags: ['autodocs'] });
</script>

<!-- At the latest version, where it opens. Drag the thumb or use the arrow keys. -->
<Story name="Latest" asChild>
	<div style="max-width: 40rem"><VersionScrubber versions={articleVersions} timeZone="America/New_York" onclose={() => {}} /></div>
</Story>

<Story name="An earlier version" asChild>
	<div style="max-width: 40rem"><VersionScrubber versions={articleVersions} index={1} timeZone="America/New_York" onclose={() => {}} /></div>
</Story>

<!-- In the composers, Restore follows the time while an earlier version is shown. -->
<Story name="With Restore" asChild>
	<div style="max-width: 40rem">
		<VersionScrubber versions={articleVersions} index={0} timeZone="America/New_York" onclose={() => {}}>
			{#snippet actions()}<Button size="sm">Restore</Button>{/snippet}
		</VersionScrubber>
	</div>
</Story>

<!-- One version: nothing to scrub, so the slider rests. -->
<Story name="One version" asChild>
	<div style="max-width: 40rem"><VersionScrubber versions={articleVersions.slice(-1)} timeZone="America/New_York" onclose={() => {}} /></div>
</Story>

<Story name="Loading" asChild>
	<div style="max-width: 40rem"><VersionScrubber versions={[]} loading onclose={() => {}} /></div>
</Story>

<Story name="Error" asChild>
	<div style="max-width: 40rem"><VersionScrubber versions={[]} error="The versions could not be read." onclose={() => {}} /></div>
</Story>

<Story name="Phone" asChild>
	<div style="max-width: 360px"><VersionScrubber versions={articleVersions} index={2} timeZone="America/New_York" onclose={() => {}} /></div>
</Story>
