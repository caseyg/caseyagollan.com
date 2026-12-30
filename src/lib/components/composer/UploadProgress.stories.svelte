<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import UploadProgress from './UploadProgress.svelte';

	const MB = 1024 * 1024;
	const one = { id: 'one', name: 'screen-20261230-143012.mp4', sent: 310 * MB, size: 824 * MB, waiting: false, stop: () => {} };
	const { Story } = defineMeta({ title: 'Composer/UploadProgress', component: UploadProgress, tags: ['!autodocs'], args: { uploads: [one] } });
</script>

{#snippet template(args: import('svelte').ComponentProps<typeof UploadProgress>)}
	<div style="max-width: 40rem"><UploadProgress {...args} /></div>
{/snippet}

<!-- A video too large for one request, on its way in pieces. -->
<Story name="Uploading" {template} />
<!-- The connection dropped: the missing piece is sent again when it is back. -->
<Story name="Reconnecting" args={{ uploads: [{ ...one, waiting: true }] }} {template} />
<Story name="Two at once" args={{ uploads: [one, { ...one, id: 'two', name: 'walkthrough.mp4', sent: 0, size: 2300 * MB }] }} {template} />
