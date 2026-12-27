<script module lang="ts">
	import type { Post } from '$lib/posts-types';

	/** Posts already fetched in this tab, by their place in the feed, and the version of the feed they are from. */
	let fetched = new Map<number, Post>();
	let version = '';
</script>

<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import HCard from '$lib/components/HCard.svelte';
	import { DateScrubber, Divider, VirtualList, type ListPlace } from '$lib/components/ui';
	import { SITE_IDENTITY } from '$lib/identity';
	import { entriesPath, STREAM_BATCH, streamPlan } from '$lib/post-stream';
	import { entryTypes, matchesFacets, type Facets } from '$lib/posts-filter';
	import { Scrubbing } from '$lib/scrubbing.svelte';
	import DateHeader from './DateHeader.svelte';
	import StreamPost from './StreamPost.svelte';
	import { feedIndexNow, renewFeedIndex } from './posts-menu.svelte';

	interface Props {
		/** The posts that came with the page, newest first. */
		posts: Post[];
		/** What the whole list holds, when there is more of it than `posts`. */
		facets?: Facets;
		/** How many posts of the list come before `posts`. */
		from?: number;
		showType?: boolean;
		activeTag?: string;
		/** The h-feed's name, for feed readers that follow the page. */
		name?: string;
	}

	let { posts, facets, from = 0, showType = true, activeTag, name = `${SITE_IDENTITY.name}’s posts` }: Props = $props();

	const feed = $derived(facets ? feedIndexNow() : undefined);
	/** Every post's place in the feed, once the index has said which there are. */
	const places = $derived.by(() => {
		const index = feed?.index;
		if (!index?.days || !facets) return undefined;
		const found: number[] = [];
		index.entries.forEach((types, i) => {
			if (matchesFacets({ types, tags: index.tags[i], year: index.years[i], own: !!index.own?.[i] }, facets)) found.push(i);
		});
		return found.length >= from + posts.length ? found : undefined;
	});
	const plan = $derived.by(() => {
		const index = feed?.index;
		if (!places || !index) return streamPlan(posts.map((post) => post.date.slice(0, 10)), posts.map(entryTypes));
		return streamPlan(places.map((i) => `${index.years[i]}-${index.days[i]}`), places.map((i) => index.entries[i]));
	});
	/** Where the posts that came with the page are in the list as it now is. */
	const offset = $derived(places ? from : 0);

	const arrived = new SvelteMap<number, Post>();
	const asked = new Set<number>();
	function find(i: number): Post | undefined {
		if (i >= offset && i < offset + posts.length) return posts[i - offset];
		return places ? (arrived.get(places[i]) ?? fetched.get(places[i])) : undefined;
	}

	let list = $state<VirtualList>();
	let near: [number, number] = [0, 0];
	/** The rows that were drawn in full when a rush began, which stay so. */
	let kept = $state.raw<[number, number]>([0, 0]);
	const scrubbing = new Scrubbing({ at: () => list?.at() ?? 0, go: (y) => list?.go(y), onrush: () => (kept = near), onsettle: fill });
	/** Long enough to be worth jumping about in. */
	let long = $state(false);

	async function fetchBatch(batch: number) {
		const now = feed?.index?.version;
		if (!places || !now || asked.has(batch)) return;
		if (version !== now) {
			fetched = new Map();
			version = now;
		}
		const wanted = places.slice(batch * STREAM_BATCH, (batch + 1) * STREAM_BATCH).filter((place, i) => !find(batch * STREAM_BATCH + i));
		if (!wanted.length) return;
		asked.add(batch);
		try {
			const response = await fetch(entriesPath(now, wanted));
			// The site was published again while the page was open.
			if (response.status === 409) return void (await renewFeedIndex());
			if (!response.ok) throw new Error(`Posts returned ${response.status}`);
			const got = (await response.json()) as Post[];
			got.forEach((post, i) => {
				fetched.set(wanted[i], post);
				arrived.set(wanted[i], post);
			});
		} catch {
			// Asked for again if they are still wanted by then.
			setTimeout(fill, 3000);
		} finally {
			asked.delete(batch);
		}
	}

	function fill() {
		if (scrubbing.rushing || near[1] <= near[0]) return;
		const first = plan.rows[near[0]]?.post ?? 0;
		const last = plan.rows[Math.min(near[1], plan.rows.length) - 1]?.post ?? first;
		for (let batch = Math.floor(first / STREAM_BATCH); batch <= Math.floor(last / STREAM_BATCH); batch++) void fetchBatch(batch);
	}

	function ondraw(first: number, end: number) {
		near = [first, end];
		fill();
	}

	function onlayout(tops: Float64Array, above: number) {
		// A month begins with its first date under the navigation; the newest, at the top of the page.
		const end = above + tops[tops.length - 1];
		scrubbing.layout(plan.months.map(([, row], i) => (i ? above + tops[row] : 0)), end);
		long = plan.months.length > 1 && end > innerHeight * 3;
	}

	/** A place to go to once the whole list is known: where the reader was, or the page of it that was asked for. */
	let waiting: ListPlace | undefined;
	export const capture = (): ListPlace | undefined => (scrollY > 0 ? list?.place() : undefined);
	export function restore(place: ListPlace | undefined) {
		if (!place) return;
		// Where the reader was comes before the page of the list the address names.
		waiting = facets && !places ? place : undefined;
		if (!waiting) list?.goTo(place);
	}

	$effect(() => {
		if (!places) return;
		untrack(() => {
			if (from && !waiting && list) {
				const { row, off } = list.place();
				waiting = { row: plan.at[from] + Math.max(0, row - 1), off };
			}
			// After the list has taken in its new rows.
			requestAnimationFrame(() => {
				if (waiting) list?.goTo(waiting);
				waiting = undefined;
				fill();
			});
		});
	});

	onMount(() => scrubbing.follow());
</script>

<!--
	A list of posts under the days they were posted on, scrolled from end to end however long it is, with a
	`DateScrubber` down the right edge. Only the posts near the window exist. The page brings the first
	of them; the rest are known by their days from the feed's index and fetched when scrolled to.
-->
<div class="post-feed h-feed">
	<data class="p-name" value={name}></data>
	<HCard variant="author" />
	<VirtualList bind:this={list} sizes={plan.sizes} heads={plan.heads} start={places ? 0 : plan.rows.length} {onlayout} {ondraw}>
		{#snippet row(i, height)}
			{@const { day, post: place, next } = plan.rows[i]}
			{#if day}
				<DateHeader dateKey={day} />
			{:else}
				{@const post = !scrubbing.rushing || (i >= kept[0] && i < kept[1]) ? find(place) : undefined}
				{#if post}
					{#if next}<Divider />{/if}
					{#key post}<StreamPost {post} {showType} {activeTag} />{/key}
				{:else}
					<div class="coming" class:next style:height="{height}px"></div>
				{/if}
			{/if}
		{/snippet}
	</VirtualList>
</div>
{#if long}
	<DateScrubber months={plan.months.map(([month]) => month)} place={scrubbing.place} onscrub={scrubbing.scrub} bind:held={scrubbing.held} />
{/if}

<style>
	/* A post that isn't here yet, or is going by too fast to read. */
	.coming {
		box-sizing: border-box;
		padding-block-end: var(--space-3);
		background: var(--surface-1) content-box;
	}

	.coming.next {
		padding-block-start: var(--space-3);
	}
</style>
