<script lang="ts">
	import { onMount } from 'svelte';
	import { Notice } from '$lib/components/ui';
	import { cleanPeopleMap, EMPTY_PEOPLE, joinIdentities, PEOPLE_API, PEOPLE_EDIT, PEOPLE_FOLLOWS_API, peopleDemoRequested, readDemoPeople, writeDemoPeople, type Identity, type PeopleMap } from '$lib/people';
	import { identities } from '$lib/people-stats';
	import type { StatsData } from '$lib/post-stats';
	import PeopleStats from './PeopleStats.svelte';

	interface Props {
		data: StatsData;
		/** When the page was made: what its spans of time count back from until the browser says today. */
		built: string;
		/** The people as saved, whole, since what is changed here is saved whole. */
		people?: PeopleMap;
		/** The owner's session token; without it (the demo) changes stay in this browser. */
		csrf?: string;
		/** Sites the posts link to, offered when an account is added. */
		linked?: Identity[];
	}

	let { data, built, people = EMPTY_PEOPLE, csrf, linked = [] }: Props = $props();

	// svelte-ignore state_referenced_locally
	let now = $state(new Date(built));
	// svelte-ignore state_referenced_locally
	let map = $state.raw<PeopleMap>(people);
	let demo = $state(false);
	let follows = $state.raw<Identity[]>([]);
	let failure = $state('');
	/** Saves go one at a time, each sending the groups as they then stand. */
	let saving = false;
	let waiting = false;

	const known = $derived(joinIdentities(identities(data), linked, follows));

	onMount(() => {
		now = new Date();
		demo = !csrf && peopleDemoRequested();
		if (demo) map = readDemoPeople() ?? map;
		void fetch(demo ? `${PEOPLE_FOLLOWS_API}?owner=demo` : PEOPLE_FOLLOWS_API, { credentials: 'same-origin' })
			.then(async (response) => (follows = response.ok ? (((await response.json()) as { follows?: Identity[] }).follows ?? []) : []))
			.catch(() => {});
	});

	async function save() {
		if (saving) {
			waiting = true;
			return;
		}
		saving = true;
		failure = '';
		try {
			const response = await fetch(PEOPLE_API, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf ?? '' }, body: JSON.stringify(map) });
			if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error);
		} catch (cause) {
			failure = (cause instanceof Error && cause.message) || 'The people weren’t saved. Try again in a moment.';
		} finally {
			saving = false;
			if (waiting) {
				waiting = false;
				void save();
			}
		}
	}

	/** A name or an account changed in the table: shown at once, and saved by itself. */
	function change(next: PeopleMap) {
		map = cleanPeopleMap(next);
		if (demo) writeDemoPeople(map);
		else if (csrf) void save();
	}
</script>

<!-- The people page wired to the site: counts from today, and lets the owner name people and add accounts to them where they stand, each change saved as it is made. -->
{#if failure}<Notice tone="error">{failure}</Notice>{/if}
<PeopleStats {data} people={map} {now} editHref={demo ? `${PEOPLE_EDIT}?owner=demo` : PEOPLE_EDIT} onchange={csrf || demo ? change : undefined} {known} />
