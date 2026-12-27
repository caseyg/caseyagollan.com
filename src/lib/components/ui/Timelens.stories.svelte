<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import Timelens from './Timelens.svelte';

	const { Story } = defineMeta({ title: 'Primitives/Timelens', component: Timelens });
	const media = 'https://files.caseyagollan.com/publishing/social/';
</script>

<script lang="ts">
	let wide: HTMLVideoElement | undefined = $state();
	let narrow: HTMLVideoElement | undefined = $state();
	let missing: HTMLVideoElement | undefined = $state();
</script>

<!-- Point at the strip for that moment's frame; press, drag, or use the arrow keys to go there. -->
<Story name="Default" asChild>
	<div style="width: 32rem; max-width: 100%">
		<!-- svelte-ignore a11y_media_has_caption -->
		<video bind:this={wide} src="{media}379996d24f9d05f001bf53fcf89ee45d50eff5a802b50f0870856b351f3b81fc.mp4" controls playsinline preload="metadata" style="display: block; width: 100%"></video>
		{#if wide}<span class="timelens-room"><Timelens id="dfa2dd6bf3c2c7ff" video={wide} /></span>{/if}
	</div>
</Story>

<!-- On a phone's width the frame stays inside the strip at both ends. -->
<Story name="Narrow" asChild>
	<div style="width: 16rem">
		<!-- svelte-ignore a11y_media_has_caption -->
		<video bind:this={narrow} src="{media}379996d24f9d05f001bf53fcf89ee45d50eff5a802b50f0870856b351f3b81fc.mp4" controls playsinline preload="metadata" style="display: block; width: 100%"></video>
		{#if narrow}<span class="timelens-room"><Timelens id="dfa2dd6bf3c2c7ff" video={narrow} /></span>{/if}
	</div>
</Story>

<!-- Its film can't be had: the strip stays still. -->
<Story name="Video not loaded" asChild>
	<div style="width: 32rem; max-width: 100%">
		<!-- svelte-ignore a11y_media_has_caption -->
		<video bind:this={missing} controls style="display: block; width: 100%"></video>
		{#if missing}<span class="timelens-room"><Timelens id="dfa2dd6bf3c2c7ff" video={missing} /></span>{/if}
	</div>
</Story>
