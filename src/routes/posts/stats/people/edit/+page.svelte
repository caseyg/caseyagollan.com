<script lang="ts">
	import { onMount } from 'svelte';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import { PeopleEditor } from '$lib/components/people';
	import { PEOPLE_CRUMB } from '$lib/components/posts/trail';
	import { Button, Notice, Page, PageHeader } from '$lib/components/ui';
	import { cleanPeopleMap, EMPTY_PEOPLE, PEOPLE_API, PEOPLE_STATS, peopleDemoRequested, readDemoPeople, samePeople, writeDemoPeople, type Identity, type PeopleMap } from '$lib/people';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	/** `?owner=demo` off production: the editor without signing in, the groups kept in this browser. */
	let demo = $state(false);
	let map = $state<PeopleMap>(data.signedIn ? data.people : EMPTY_PEOPLE);
	let saved = $state<PeopleMap>(data.signedIn ? data.people : EMPTY_PEOPLE);
	let identities = $state<Identity[]>([]);
	let saving = $state(false);
	let failure = $state('');
	/** The last save reached the site but not the content repository: Save stays on, to try again. */
	let uncommitted = $state(false);

	const open = $derived(data.signedIn || demo);
	const changed = $derived(!samePeople(map, saved));
	const back = $derived(demo ? `${PEOPLE_STATS}?owner=demo` : PEOPLE_STATS);

	onMount(() => {
		if (!data.signedIn && peopleDemoRequested()) {
			demo = true;
			map = saved = readDemoPeople() ?? EMPTY_PEOPLE;
		}
		void fetch(`${PEOPLE_STATS}accounts.json`)
			.then(async (response) => {
				if (!response.ok) throw new Error();
				identities = (await response.json()) as Identity[];
			})
			.catch(() => (failure = 'The accounts couldn’t be read. Reload to try again.'));
	});

	async function save() {
		if (saving) return;
		failure = '';
		const clean = cleanPeopleMap(map);
		if (demo) {
			writeDemoPeople(clean);
			map = saved = clean;
			return;
		}
		if (!data.signedIn) return;
		saving = true;
		try {
			const response = await fetch(PEOPLE_API, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': data.csrf }, body: JSON.stringify(clean) });
			const answer = (await response.json().catch(() => ({}))) as { error?: string; map?: unknown; committed?: boolean | null };
			if (!response.ok) throw new Error(answer.error ?? 'The people weren’t saved. Try again in a moment.');
			map = saved = cleanPeopleMap(answer.map ?? clean);
			uncommitted = answer.committed === false;
			if (uncommitted) failure = 'Saved to the site, but not to GitHub. Save again to retry.';
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The people weren’t saved. Try again in a moment.';
		} finally {
			saving = false;
		}
	}

	function onkeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			void save();
		}
	}
</script>

<svelte:head><title>Edit people · Casey Gollan</title></svelte:head>
<svelte:window {onkeydown} />

<Page as="main" class="people-edit">
	{#if !open}
		<PageHeader trail={[PEOPLE_CRUMB]} />
		<OwnerSignIn title="Sign in to edit people" />
	{:else}
		<ComposerBar close={{ href: back, label: 'Close' }} title="People" icon="group">
			{#snippet actions()}
				<Button variant="primary" disabled={saving || !(changed || uncommitted)} onclick={save}>{saving ? 'Saving…' : changed || uncommitted ? 'Save' : 'Saved'}</Button>
			{/snippet}
		</ComposerBar>
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		<PeopleEditor {identities} bind:value={map} />
	{/if}
</Page>

<style>
	:global(.page.people-edit) {
		padding-top: var(--space-6);
	}
</style>
