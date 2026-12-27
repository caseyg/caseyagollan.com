<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import VideoPosts from './VideoPosts.svelte';

	const url = 'https://files.caseyagollan.com/publishing/2026/12/cc25db69-3c6a-4937-bbd7-90a3596b7b92.mp4';
	const other = url.replace('cc25', 'dd25');
	const { Story } = defineMeta({
		title: 'Composer/VideoPosts', component: VideoPosts, tags: ['!autodocs'],
		args: { videos: [{ url, name: '' }], markdown: '', csrf: 'story', ready: async () => undefined }
	});
</script>

{#snippet template(args: import('svelte').ComponentProps<typeof VideoPosts>)}
	<div style="max-width: 40rem"><VideoPosts {...args} /></div>
{/snippet}

<!-- In a post being written that holds an uploaded video. -->
<Story name="Offered" {template} />
<Story name="Two videos" args={{ videos: [{ url, name: 'Walking through the plugin' }, { url: other, name: '' }], status: { video: url, state: 'words', done: 120, of: 624 } }} {template} />
<!-- The transcript goes into the draft a minute at a time, then the pictures. -->
<Story name="Transcribing" args={{ status: { video: url, state: 'words', done: 180, of: 624 } }} {template} />
<Story name="Captioning" args={{ status: { video: url, state: 'pictures', done: 7, of: 19 } }} {template} />
<Story name="Stopped" args={{ status: { video: url, state: 'stopped' } }} {template} />
<Story name="Failed" args={{ status: { video: url, state: 'failed', message: 'The transcript stopped at 4:12.' } }} {template} />
