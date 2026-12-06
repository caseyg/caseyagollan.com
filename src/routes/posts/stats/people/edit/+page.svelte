<script lang="ts">
	import { onMount } from 'svelte';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import { PeopleEditor } from '$lib/components/people';
	import { PEOPLE_CRUMB } from '$lib/components/posts/trail';
	import { Button, Notice, Page, PageHeader } from '$lib/components/ui';
	import { cleanPeopleMap, EMPTY_PEOPLE, joinIdentities, PEOPLE_API, PEOPLE_FOLLOWS_API, PEOPLE_LINKS, PEOPLE_STATS, peopleDemoRequested, readDemoPeople, samePeople, writeDemoPeople, type Identity, type PeopleMap } from '$lib/people';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	/** `?owner=demo` off production: the editor without signing in, the groups kept in this browser. */
	let demo = $state(false);
	let map = $state<PeopleMap>(data.signedIn ? data.people : EMPTY_PEOPLE);
	let saved = $state<PeopleMap>(data.signedIn ? data.people : EMPTY_PEOPLE);
	let identities = $state<Identity[]>([]);
	/** Sites the posts link to, then who Casey follows: only offered as a field is typed in, so the page does without them if they can't be read. */
	let linked = $state<Identity[]>([]);
	let follows = $state<Identity[]>([]);
	let saving = $state(false);
	let failure = $state('');
	/** The last save reached the site but not the content repository yet. */
	let uncommitted = $state(false);

	const open = $derived(data.signedIn || demo);
	const changed = $derived(!samePeople(map, saved));
	const back = $derived(demo ? `${PEOPLE_STATS}?owner=demo` : PEOPLE_STATS);

	onMount(() => {
		if (!data.signedIn && peopleDemoRequested()) {
			demo = true;
			map = saved = readDemoPeople() ?? EMPTY_PEOPLE;
		}
		void fetch(`${PEOPLE_STATS}/accounts.json`)
			.then(async (response) => {
				if (!response.ok) throw new Error();
				identities = (await response.json()) as Identity[];
			})
			.catch(() => (failure = 'The accounts couldn’t be read. Reload to try again.'));
		void fetch(PEOPLE_LINKS)
			.then(async (response) => (linked = response.ok ? ((await response.json()) as Identity[]) : []))
			.catch(() => {});
		void fetch(PEOPLE_FOLLOWS_API)
			.then(async (response) => (follows = response.ok ? (((await response.json()) as { follows?: Identity[] }).follows ?? []) : []))
			.catch(() => {});
	});

	/** Groups waiting for a save, and a save sent to the site but not yet to the content repository. */
	let timer: ReturnType<typeof setTimeout> | undefined;
	let commitTimer: ReturnType<typeof setTimeout> | undefined;
	const SAVE_AFTER = 600;
	/** The content repository gets one commit once the changes pause, not one per change: each commit is a build. */
	const COMMIT_AFTER = 20_000;

	// Every change saves itself: nothing waits on a button.
	$effect(() => {
		// Read whole, so a further change after a failed save is noticed too.
		JSON.stringify(map);
		if (!open || !changed) return;
		clearTimeout(timer);
		timer = setTimeout(() => void save(), SAVE_AFTER);
		return () => clearTimeout(timer);
	});

	function send(clean: PeopleMap, commit: boolean, keepalive = false) {
		return fetch(commit ? PEOPLE_API : `${PEOPLE_API}?commit=later`, { method: 'POST', credentials: 'same-origin', keepalive, headers: { 'content-type': 'application/json', 'x-csrf-token': data.csrf ?? '' }, body: JSON.stringify(clean) });
	}

	async function save(commit = false) {
		if (saving) return;
		clearTimeout(timer);
		failure = '';
		const clean = cleanPeopleMap(map);
		if (demo) {
			writeDemoPeople(clean);
			saved = clean;
			return;
		}
		if (!data.signedIn) return;
		saving = true;
		try {
			const response = await send(clean, commit);
			const answer = (await response.json().catch(() => ({}))) as { error?: string; committed?: boolean | null };
			if (!response.ok) throw new Error(answer.error ?? 'The people weren’t saved. Try again in a moment.');
			// `map` may have moved on while this was sent: the effect above saves it again.
			saved = clean;
			clearTimeout(commitTimer);
			uncommitted = !commit || answer.committed === false;
			if (answer.committed === false) failure = 'Saved to the site, but not to GitHub.';
			else if (!commit) commitTimer = setTimeout(() => void save(true), COMMIT_AFTER);
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The people weren’t saved. Try again in a moment.';
		} finally {
			saving = false;
		}
	}

	/** Leaving with a change or a commit still waiting: send it on the way out. */
	function onpagehide() {
		if (demo) {
			if (changed) writeDemoPeople(cleanPeopleMap(map));
			return;
		}
		if (!data.signedIn || !(changed || uncommitted)) return;
		clearTimeout(timer);
		clearTimeout(commitTimer);
		void send(cleanPeopleMap(map), true, true).catch(() => {});
	}

	function onkeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			void save(true);
		}
	}
</script>

<svelte:head><title>Edit people · Casey Gollan</title></svelte:head>
<svelte:window {onkeydown} {onpagehide} />

<Page as="main" class="people-edit">
	{#if !open}
		<PageHeader trail={[PEOPLE_CRUMB]} />
		<OwnerSignIn title="Sign in to edit people" />
	{:else}
		<ComposerBar close={{ href: back, label: 'Close' }} title="People" icon="group">
			{#snippet actions()}
				<Button variant="primary" disabled={saving || !(changed || failure)} onclick={() => save(true)}>{saving ? 'Saving…' : failure ? 'Save' : changed ? 'Saving…' : 'Saved'}</Button>
			{/snippet}
		</ComposerBar>
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		<PeopleEditor {identities} more={joinIdentities(linked, follows)} bind:value={map} />
	{/if}
</Page>

<style>
	:global(.page.people-edit) {
		padding-top: var(--space-6);
	}
</style>
