<script lang="ts">
	import { onMount } from 'svelte';
	import { DraftHillSession } from '$lib/draft-hill-client.svelte';
	import { ownerSignedIn } from '$lib/owner';
	import { EMPTY_PEOPLE, PEOPLE_STATS, type PeopleMap } from '$lib/people';
	import { LivePeople } from '$lib/people-client.svelte';
	import type { StatsData } from '$lib/post-stats';
	import PostStats from './PostStats.svelte';

	interface Props {
		data: StatsData;
		/** When the page was built: what its spans of time count back from until the browser says today. */
		built: string;
		/** Sample owner figures, for Storybook. */
		demo?: boolean;
		/** The people as grouped when the page was built; the saved groups replace them once asked for. */
		people?: PeopleMap;
	}

	let { data, built, demo = false, people = EMPTY_PEOPLE }: Props = $props();
	// svelte-ignore state_referenced_locally
	const grouped = new LivePeople(people);

	let now = $state(new Date(built));
	const session = new DraftHillSession();
	let queued = $state<number | undefined>();
	let owner = $state(false);

	onMount(() => {
		now = new Date();
		void grouped.load();
		void ownerSignedIn().then((signedIn) => (owner = signedIn));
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

	const unpublished = $derived(
		session.mode === 'visitor' ? undefined : { drafts: session.items.length, onHill: session.items.filter((item) => !item.hidden).length, queued }
	);
</script>

<!-- The stats page wired to the site: counts from today, and adds the owner's drafts and sending queue for the owner alone. -->
<PostStats {data} {now} {unpublished} people={grouped.map} peopleHref={grouped.demo ? `${PEOPLE_STATS}?owner=demo` : owner ? PEOPLE_STATS : undefined} />
