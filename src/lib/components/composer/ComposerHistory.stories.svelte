<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ComposerHistory from './ComposerHistory.svelte';
	import { articleVersions } from '$lib/storybook/fixtures';

	const { Story } = defineMeta({ title: 'Composer/ComposerHistory', component: ComposerHistory, tags: ['!autodocs'] });
</script>

<script lang="ts">
	let restored = $state('');
	let viewing = $state(false);
</script>

<!-- Behind the composers' clock button: an earlier version is drawn where the editor was, with Restore. -->
<Story name="Open" asChild>
	<div style="max-width: 40rem">
		<div hidden={viewing}><textarea rows="6" style="width: 100%" value={restored || articleVersions.at(-1)!.content}></textarea></div>
		<ComposerHistory source={{ draft: 'demo' }} open bind:viewing versions={articleVersions} timeZone="America/New_York" onrestore={(version) => { restored = version.content; }} />
	</div>
</Story>
