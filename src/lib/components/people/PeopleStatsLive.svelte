<script lang="ts">
	import { onMount } from 'svelte';
	import { ownerSignedIn } from '$lib/owner';
	import { EMPTY_PEOPLE, PEOPLE_EDIT, type PeopleMap } from '$lib/people';
	import { LivePeople } from '$lib/people-client.svelte';
	import type { StatsData } from '$lib/post-stats';
	import PeopleStats from './PeopleStats.svelte';

	interface Props {
		data: StatsData;
		/** When the page was built: what its spans of time count back from until the browser says today. */
		built: string;
		/** The people as grouped when the page was built. */
		people?: PeopleMap;
	}

	let { data, built, people = EMPTY_PEOPLE }: Props = $props();

	// svelte-ignore state_referenced_locally
	let now = $state(new Date(built));
	// svelte-ignore state_referenced_locally
	const grouped = new LivePeople(people);
	let owner = $state(false);

	onMount(() => {
		now = new Date();
		void grouped.load();
		void ownerSignedIn().then((signedIn) => (owner = signedIn));
	});

	const editHref = $derived(grouped.demo ? `${PEOPLE_EDIT}?owner=demo` : owner ? PEOPLE_EDIT : undefined);
</script>

<!-- The people page wired to the site: counts from today, takes the groups as last saved, and gives the owner the way to edit them. -->
<PeopleStats {data} people={grouped.map} {now} {editHref} />
