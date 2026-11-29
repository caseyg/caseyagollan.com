<script lang="ts">
	import { untrack } from 'svelte';
	import { Button, Heading, Notice, TextField } from '$lib/components/ui';
	import type { SocialService } from '$lib/social-text';
	import { DEFAULT_TEMPLATES, TEMPLATE_MAX, renderTemplate, templateProblem, type SyndicationTemplates } from '$lib/syndication-template';

	interface Props {
		/** The saved templates. */
		templates: SyndicationTemplates;
		busy?: boolean;
		/** Save both. Returns why it couldn't, or nothing. */
		onsave: (templates: SyndicationTemplates) => Promise<string | void> | string | void;
	}

	let { templates, busy = false, onsave }: Props = $props();

	const NETWORKS: { service: SocialService; name: string }[] = [{ service: 'bluesky', name: 'Bluesky' }, { service: 'mastodon', name: 'Mastodon' }];
	const PLACES = [
		{ place: '{title}', says: 'The post’s title' },
		{ place: '{text}', says: 'The post’s text, cut short if it has to be' },
		{ place: '{link}', says: 'A link to the post' },
		{ place: '{more}', says: 'A link to the post, only when its text is cut short' }
	];
	/** A long post and a short one, to show what a template does with each. */
	const SHORT = { text: 'A short note.', link: 'https://caseyagollan.com/2026/11/29/note/' };

	let draft = $state<SyndicationTemplates>(untrack(() => ({ ...templates })));
	let failed = $state('');
	let last = $state<SocialService>('bluesky');
	// A save elsewhere, or the answer to this one, replaces what is shown.
	$effect(() => { const saved = templates; untrack(() => { draft = { ...saved }; }); });

	const changed = $derived(NETWORKS.some(({ service }) => draft[service] !== templates[service]));
	const isDefault = $derived(NETWORKS.every(({ service }) => draft[service] === DEFAULT_TEMPLATES[service]));
	const problem = $derived(NETWORKS.map(({ service }) => (draft[service].trim() ? templateProblem(draft[service]) : '')).find(Boolean) ?? '');
	const sample = (service: SocialService) => renderTemplate(draft[service].trim() ? draft[service] : DEFAULT_TEMPLATES[service], SHORT, service) ?? '';

	function insert(place: string) {
		draft[last] = `${draft[last]}${draft[last] && !/\s$/.test(draft[last]) ? ' ' : ''}${place}`;
	}
	async function save() {
		failed = '';
		failed = (await onsave({ ...draft })) || '';
	}
</script>

<!-- How each network's copy of a post is written when it goes out without being reviewed first. -->
<div class="templates">
	<div class="templates-head">
		<Heading level={3} size="subtitle">Social copies</Heading>
		<span class="templates-places" role="group" aria-label="Insert into the template">
			{#each PLACES as { place, says } (place)}
				<Button size="sm" variant="secondary" title={says} aria-label="Insert {place}: {says}" onclick={() => insert(place)}>{place}</Button>
			{/each}
		</span>
	</div>
	{#if failed || problem}<Notice tone="error">{failed || problem}</Notice>{/if}
	<div class="templates-fields">
		{#each NETWORKS as { service, name } (service)}
			<div class="templates-field">
				<TextField label={name} multiline mono maxlength={TEMPLATE_MAX} bind:value={draft[service]} onfocus={() => { last = service; }} />
				<p class="templates-sample" aria-label="{name} copy of a short note">{sample(service)}</p>
			</div>
		{/each}
	</div>
	<div class="templates-actions">
		<Button size="sm" variant="primary" disabled={busy || !changed || !!problem} onclick={save}>Save</Button>
		<Button size="sm" disabled={busy || isDefault} onclick={() => { draft = { ...DEFAULT_TEMPLATES }; }}>Reset</Button>
	</div>
</div>

<style>
	.templates { margin-top: var(--space-5); }
	.templates-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
	.templates-places { display: flex; flex-wrap: wrap; gap: var(--space-1); }
	.templates-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); gap: var(--space-4); margin: var(--space-3) 0; }
	.templates-sample { margin: var(--space-2) 0 0; color: var(--text-secondary); font-size: var(--fs-sm); white-space: pre-wrap; overflow-wrap: anywhere; }
	.templates-actions { display: flex; gap: var(--space-2); }
</style>
