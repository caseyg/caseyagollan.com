<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ScrubberBar from './ScrubberBar.svelte';
	import Slider from './Slider.svelte';

	const { Story } = defineMeta({ title: 'Primitives/ScrubberBar', component: ScrubberBar, tags: ['!autodocs'] });
	let value = $state(3);
</script>

<!-- The shell that `posts/VersionScrubber` and `posts/YearScrubber` are drawn in: a slider with whatever names its value. -->
<Story asChild name="With a slider">
	<div style="max-width:28rem">
		<ScrubberBar label="Step">
			<span style="flex:1"><Slider label="Step" min={0} max={9} bind:value /></span>
			<span style="padding-inline-end:var(--space-2)">{value + 1}/10</span>
		</ScrubberBar>
	</div>
</Story>
<Story asChild name="Narrow">
	<div style="width:16rem">
		<ScrubberBar label="Step"><span style="flex:1"><Slider label="Step" min={0} max={9} bind:value /></span></ScrubberBar>
	</div>
</Story>
