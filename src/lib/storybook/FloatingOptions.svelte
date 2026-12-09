<script lang="ts">
	import PostOptions from '$lib/components/composer/PostOptions.svelte';
	import ComposerToolbar from '$lib/components/composer/ComposerToolbar.svelte';
	import { Button } from '$lib/components/ui';

	let open = $state(false);
	let options = $state<PostOptions>();
</script>

<!-- The options as the composers show them: floating over the page from the sliders button. -->
<div style="max-width: 40rem; padding-top: 16rem">
	<PostOptions bind:this={options} bind:open format="markdown" source={false} slug="" published="" timeZone="America/New_York" attribution="" />
	<ComposerToolbar label="Post options">
		<Button variant="icon" icon="sliders" label="Slug, date and format" pressed={open} {...options?.trigger} />
	</ComposerToolbar>
</div>
