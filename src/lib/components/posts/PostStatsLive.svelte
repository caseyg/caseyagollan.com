<script lang="ts">
	import { onMount } from 'svelte';
	import { DraftHillSession } from '$lib/draft-hill-client.svelte';
	import { ownerSignedIn } from '$lib/owner';
	import { cleanPeopleMap, EMPTY_PEOPLE, PEOPLE_STATS, PEOPLE_STATS_API, peopleDemoRequested, readDemoPeople, type PeopleMap } from '$lib/people';
	import type { StatsData } from '$lib/post-stats';
	import PostStats from './PostStats.svelte';

	interface Props {
		data: StatsData;
		/** When the page was built: what its spans of time count back from until the browser says today. */
		built: string;
		/** Sample owner figures, for Storybook. */
		demo?: boolean;
	}

	let { data, built, demo = false }: Props = $props();

	/** The page is built without whose posts it answers; the owner's browser asks for the stats with them, and the groups. */
	let full = $state.raw<{ stats: StatsData; people: PeopleMap; href: string } | undefined>();

	let now = $state(new Date(built));
	const session = new DraftHillSession();
	let queued = $state<number | undefined>();

	onMount(() => {
		now = new Date();
		void people();
		void session.load(false, demo).then(async () => {
			if (session.mode === 'demo') queued = 2;
			if (session.mode !== 'owner' || !(await ownerSignedIn())) return;
			// Where publishing is off (a preview) there is no queue to count, and the row is left out.
			const response = await fetch('/api/publishing/delivery', { credentials: 'same-origin', cache: 'no-store' }).catch(() => undefined);
			if (!response?.ok) return;
			const state = (await response.json().catch(() => undefined)) as { queue?: unknown[] } | undefined;
			if (Array.isArray(state?.queue)) queued = state.queue.length;
		});
	});

	async function people() {
		const sample = peopleDemoRequested();
		if (!sample && !(await ownerSignedIn())) return;
		const response = await fetch(sample ? `${PEOPLE_STATS_API}?owner=demo` : PEOPLE_STATS_API, { credentials: 'same-origin', cache: 'no-store' }).catch(() => undefined);
		if (!response?.ok) return;
		const answer = (await response.json().catch(() => undefined)) as { stats?: StatsData; people?: unknown } | undefined;
		if (!answer?.stats) return;
		full = { stats: answer.stats, people: (sample && readDemoPeople()) || cleanPeopleMap(answer.people ?? EMPTY_PEOPLE), href: sample ? `${PEOPLE_STATS}?owner=demo` : PEOPLE_STATS };
	}

	const unpublished = $derived(
		session.mode === 'visitor' ? undefined : { drafts: session.items.length, onHill: session.items.filter((item) => !item.hidden).length, queued }
	);
</script>

<!-- The stats page wired to the site: counts from today, and adds the owner's drafts, sending queue and people for the owner alone. -->
<PostStats data={full?.stats ?? data} {now} {unpublished} people={full?.people} peopleHref={full?.href} />
