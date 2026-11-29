<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import type { PostingSettings } from '$lib/posting-settings';
	import PostFormat from './PostFormat.svelte';

	const save = async (settings: PostingSettings) => settings;

	const { Story } = defineMeta({ title: 'Site/Account/PostFormat', component: PostFormat });
</script>

<!-- On /account under Posting: new posts of every type start in Markdown. -->
<Story name="Markdown" args={{ load: async () => ({ format: 'markdown' }), save }} />

<!-- Changed to plain text. -->
<Story name="Plain text" args={{ load: async () => ({ format: 'text' }), save }} />

<!-- The change could not be saved: the choice goes back and says why. -->
<Story name="Not saved" args={{ load: async () => ({ format: 'markdown' }), save: async () => { throw new Error('The change wasn’t saved. Try again in a moment.'); } }} />
