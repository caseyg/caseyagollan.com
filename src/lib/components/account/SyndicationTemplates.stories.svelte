<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SyndicationTemplates from './SyndicationTemplates.svelte';
	import { DEFAULT_TEMPLATES } from '$lib/syndication-template';

	const saved = () => new Promise<void>((resolve) => setTimeout(resolve, 300));
	const { Story } = defineMeta({ title: 'Site/Account/SyndicationTemplates', component: SyndicationTemplates, parameters: { docs: { story: { height: '360px' } } } });
</script>

<!-- How each network's copy is written when a post goes out on its own. Under each is what a short note becomes. -->
<Story name="Defaults" args={{ templates: DEFAULT_TEMPLATES, onsave: saved }} />

<Story name="A link on one network" args={{ templates: { bluesky: '{title}\n\n{text}\n\n{more}', mastodon: '{title}\n\n{text}\n\n{link}' }, onsave: saved }} />

<Story name="Could not be saved" args={{ templates: { ...DEFAULT_TEMPLATES, bluesky: 'New: {text}' }, onsave: async () => 'That didn’t go through. Try again in a moment.' }} />
