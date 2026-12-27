<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import SeriesSidebar from '../posts/SeriesSidebar.svelte';
	import PinnedPosts from './PinnedPosts.svelte';
	import type { SearchPickItem } from '$lib/components/ui';
	import type { PinnedPost } from '$lib/composer-pins';
	import type { IndexItem } from '$lib/post-index';
	import { writingSeries, type SeriesOutline } from '$lib/tag-outline';

	interface Props {
		/** The post being written, as a tag's outline names it: `draft:<id>` or its address; none before it is first saved. */
		current?: string;
		/** Its tags as they stand in the form. */
		tags?: string[];
		/** What to show instead of asking the site, with changes kept on the page, as in Storybook. */
		demo?: { pins: PinnedPost[]; series: SeriesOutline[]; posts?: SearchPickItem[] };
	}

	let { current, tags = [], demo }: Props = $props();

	let pins = $state<PinnedPost[]>(untrack(() => demo?.pins ?? []));
	let outlines = $state.raw<SeriesOutline[]>(untrack(() => demo?.series ?? []));
	let ready = $state(untrack(() => !!demo));
	let busy = $state(false);
	let error = $state('');
	let csrf = '';
	const series = $derived(writingSeries(outlines, current, tags));

	/** Reads the pins and the series again, as after the draft was put on an outline. */
	export async function refresh() {
		if (demo) return;
		try {
			const response = await fetch('/api/composer/sidebar', { credentials: 'same-origin', cache: 'no-store' });
			if (!response.ok) throw new Error();
			const answer = (await response.json()) as { csrf: string; pins: PinnedPost[]; series: SeriesOutline[]; error?: string };
			csrf = answer.csrf;
			pins = answer.pins;
			outlines = answer.series;
			error = answer.error ?? '';
			ready = !answer.error;
		} catch {
			error = 'Pinned posts and series could not be loaded.';
		}
	}
	onMount(() => void refresh());

	async function find(): Promise<SearchPickItem[]> {
		if (demo) return demo.posts ?? [];
		const response = await fetch('/posts/index-data.json');
		if (!response.ok) throw new Error();
		const items = (await response.json()) as IndexItem[];
		// Other people's posts, liked or passed on, are not examples of Casey's writing.
		return items.filter((item) => item.kind !== 'like' && item.kind !== 'repost').map((item) => ({ value: item.href, label: item.title, address: `https://caseyagollan.com${item.href}` }));
	}

	async function change(action: 'pin' | 'unpin', href: string) {
		if (demo) {
			const label = demo.posts?.find((post) => post.value === href)?.label ?? href;
			pins = action === 'pin' ? [...pins, { href, title: label }] : pins.filter((pin) => pin.href !== href);
			return;
		}
		if (busy) return;
		busy = true;
		error = '';
		try {
			const response = await fetch('/api/composer/sidebar', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify({ action, href }) });
			const answer = (await response.json().catch(() => ({}))) as { pins?: PinnedPost[]; error?: string };
			if (!response.ok || !answer.pins) throw new Error(answer.error);
			pins = answer.pins;
		} catch (cause) {
			error = (cause instanceof Error && cause.message) || 'The change wasn’t saved. Try again in a moment.';
		} finally {
			busy = false;
		}
	}
</script>

<!--
	Beside the writing in `/new` and the post editor: the posts pinned there, then each series the
	post is part of, or whose tag it carries, with its whole outline and the post marked in it.
	Everything opens in a new tab, so the writing stays where it is.
-->
<PinnedPosts {pins} {find} {error} disabled={!ready || busy} onpin={(href) => void change('pin', href)} onunpin={(href) => void change('unpin', href)} />
{#if series.length}<SeriesSidebar {series} current={current ?? ''} writing />{/if}
