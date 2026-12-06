<script lang="ts">
	import { onMount } from 'svelte';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import { PeopleEditor } from '$lib/components/people';
	import { PEOPLE_CRUMB } from '$lib/components/posts/trail';
	import { Button, Notice, Page, PageHeader } from '$lib/components/ui';
	import { cleanPeopleMap, EMPTY_PEOPLE, joinIdentities, PEOPLE_API, PEOPLE_FOLLOWS_API, PEOPLE_PROFILES_API, PEOPLE_STATS, peopleDemoRequested, readDemoPeople, samePeople, writeDemoPeople, type Identity, type PeopleMap } from '$lib/people';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	/** `?owner=demo` off production: the editor without signing in, the groups kept in this browser. */
	let demo = $state(false);
	let map = $state<PeopleMap>(data.signedIn ? data.people : EMPTY_PEOPLE);
	let saved = $state<PeopleMap>(data.signedIn ? data.people : EMPTY_PEOPLE);
	/** The sites each account's own profile names: read a batch at a time, so the suggestions fill in as they come. */
	let profiles = $state.raw<Record<string, { sites: string[]; own?: string[] }>>({});
	const identities = $derived((data.identities ?? []).map((identity) => (profiles[identity.id.toLowerCase()] ? { ...identity, ...profiles[identity.id.toLowerCase()] } : identity)));
	/** Sites the posts link to, then who Casey follows: only offered as a field is typed in, so the page does without them if they can't be read. */
	const linked = $derived(data.linked ?? []);
	let follows = $state<Identity[]>([]);
	let saving = $state(false);
	let failure = $state('');

	const open = $derived(data.signedIn || demo);
	const changed = $derived(!samePeople(map, saved));
	const back = $derived(demo ? `${PEOPLE_STATS}?owner=demo` : PEOPLE_STATS);

	onMount(() => {
		if (!data.signedIn && peopleDemoRequested()) {
			demo = true;
			map = saved = readDemoPeople() ?? EMPTY_PEOPLE;
		}
		void fetch(demo ? `${PEOPLE_FOLLOWS_API}?owner=demo` : PEOPLE_FOLLOWS_API, { credentials: 'same-origin' })
			.then(async (response) => (follows = response.ok ? (((await response.json()) as { follows?: Identity[] }).follows ?? []) : []))
			.catch(() => {});
		void readProfiles();
	});

	/** Asks for the profiles until every account's has been read; a batch that brings nothing new ends it. */
	async function readProfiles() {
		let left = Infinity;
		for (let asked = 0; asked < 40; asked++) {
			const response = await fetch(demo ? `${PEOPLE_PROFILES_API}?owner=demo` : PEOPLE_PROFILES_API, { credentials: 'same-origin' }).catch(() => undefined);
			if (!response?.ok) return;
			const answer = (await response.json().catch(() => ({}))) as { profiles?: typeof profiles; remaining?: number };
			profiles = answer.profiles ?? {};
			const remaining = answer.remaining ?? 0;
			if (!remaining || remaining >= left) return;
			left = remaining;
		}
	}

	let timer: ReturnType<typeof setTimeout> | undefined;
	const SAVE_AFTER = 600;

	// Every change saves itself: nothing waits on a button.
	$effect(() => {
		// Read whole, so a further change after a failed save is noticed too.
		JSON.stringify(map);
		if (!open || !changed) return;
		clearTimeout(timer);
		timer = setTimeout(() => void save(), SAVE_AFTER);
		return () => clearTimeout(timer);
	});

	function send(clean: PeopleMap, keepalive = false) {
		return fetch(PEOPLE_API, { method: 'POST', credentials: 'same-origin', keepalive, headers: { 'content-type': 'application/json', 'x-csrf-token': data.csrf ?? '' }, body: JSON.stringify(clean) });
	}

	async function save() {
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
			const response = await send(clean);
			const answer = (await response.json().catch(() => ({}))) as { error?: string };
			if (!response.ok) throw new Error(answer.error ?? 'The people weren’t saved. Try again in a moment.');
			// `map` may have moved on while this was sent: the effect above saves it again.
			saved = clean;
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The people weren’t saved. Try again in a moment.';
		} finally {
			saving = false;
		}
	}

	/** Leaving with a change still waiting: send it on the way out. */
	function onpagehide() {
		if (!changed) return;
		clearTimeout(timer);
		if (demo) writeDemoPeople(cleanPeopleMap(map));
		else if (data.signedIn) void send(cleanPeopleMap(map), true).catch(() => {});
	}

	function onkeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			void save();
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
				<Button variant="primary" disabled={saving || !(changed || failure)} onclick={() => save()}>{saving ? 'Saving…' : failure ? 'Save' : changed ? 'Saving…' : 'Saved'}</Button>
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
