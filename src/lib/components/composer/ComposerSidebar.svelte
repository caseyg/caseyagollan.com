<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import SeriesEditor from '../posts/SeriesEditor.svelte';
	import SeriesSidebar from '../posts/SeriesSidebar.svelte';
	import PinnedPosts from './PinnedPosts.svelte';
	import { Button, Heading, Notice, type SearchPickItem } from '$lib/components/ui';
	import type { PinnedPost } from '$lib/composer-pins';
	import type { IndexItem } from '$lib/post-index';
	import { combinedRows, seriesParts, seriesRows } from '$lib/series-outliner/rows';
	import { sameRef, writingSeries, type CombinedDrafts, type OutlineCandidate, type OutlineLine, type SeriesOutline } from '$lib/tag-outline';
	import type { TagTree } from '$lib/tag-tree';

	interface Props {
		/** The post being written, as a tag's outline names it: `draft:<id>` or its address; none before it is first saved. */
		current?: string;
		/** Its tags as they stand in the form. */
		tags?: string[];
		/** What to show instead of asking the site, with changes kept on the page, as in Storybook. */
		demo?: { pins: PinnedPost[]; series: SeriesOutline[]; posts?: SearchPickItem[]; pool?: OutlineCandidate[]; tree?: TagTree };
		/** Saves a draft that isn't saved yet, which a series can only link once it is. */
		onneed?: () => Promise<unknown>;
	}

	let { current, tags = [], demo, onneed }: Props = $props();

	const id = $props.id();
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
	onMount(() => {
		void refresh();
		// An edit of the series that wasn't saved here before comes back to be saved.
		try {
			if (!demo && current && localStorage.getItem(kept(current))) void edit();
		} catch {
			/* Private browsing: nothing kept. */
		}
	});

	/* The series, edited here. */
	interface Opened {
		rows: OutlineLine[];
		pool: OutlineCandidate[];
		tree: TagTree;
		csrf: string;
		every: SeriesOutline[];
		here?: OutlineCandidate;
		keep: string;
	}
	const kept = (ref: string) => `series-kept:${ref}`;
	let opened = $state.raw<Opened | null>(null);
	let opening = $state(false);
	let failure = $state('');
	let editor = $state<SeriesEditor>();
	let changed = $state(false);
	let saving = $state(false);

	/** The series the post is in, read fresh, in one outliner; with `add`, another begun with the post on it. */
	async function edit(add = false) {
		if (opening) return;
		failure = '';
		if (!opened) {
			opening = true;
			try {
				if (add && !current) {
					await onneed?.();
					await tick();
					// Its own notice says why it wasn't saved.
					if (!current) return;
				}
				const answer = demo ? { csrf: '', rows: seriesRows(outlines), pool: demo.pool ?? [], tree: demo.tree ?? { tags: [], hidden: [], renamed: {} } } : await readSeries();
				// The post being written has its title beside this, in its own form.
				const own = <T extends { ref: string; named?: string }>(one: T): T => (current && sameRef(one.ref) === sameRef(current) ? { ...one, named: undefined } : one);
				const every = seriesParts(answer.rows.map(own)).parts;
				const pool = answer.pool.map(own);
				const mine = writingSeries(every, current, tags).flatMap((one) => every.find((other) => other.tag === one.tag) ?? []);
				opened = { ...answer, pool, rows: seriesRows(mine), every, here: pool.find((one) => !!current && sameRef(one.ref) === sameRef(current)), keep: kept(current ?? '') };
			} catch {
				failure = 'The series could not be loaded.';
				return;
			} finally {
				opening = false;
			}
			await tick();
		}
		if (add) editor?.add(opened?.here);
	}
	async function readSeries() {
		const response = await fetch('/api/tags/outline?every', { credentials: 'same-origin', cache: 'no-store' });
		if (!response.ok) throw new Error();
		return (await response.json()) as { csrf: string; rows: OutlineLine[]; pool: OutlineCandidate[]; tree: TagTree };
	}
	function close() {
		editor?.drop();
		opened = null;
	}
	/** Shown as saved until the next read. */
	function took(saved: SeriesOutline[]) {
		const was = seriesParts(opened?.rows ?? []).parts;
		const gone = (tag: string) => [...was, ...saved].some((one) => one.tag.toLowerCase() === tag.toLowerCase());
		outlines = [...outlines.map((one) => saved.find((other) => other.tag.toLowerCase() === one.tag.toLowerCase()) ?? one).filter((one) => saved.includes(one) || !gone(one.tag)), ...saved.filter((one) => !outlines.some((other) => other.tag.toLowerCase() === one.tag.toLowerCase()))].filter((one) => one.lines.length);
		opened = null;
	}
	/** Two drafts made one there, which is saved already. */
	function combined(change: CombinedDrafts<OutlineLine>) {
		outlines = outlines.map((one) => ({ ...one, lines: combinedRows(one.lines, change) }));
	}
	/** Saves the series rather than the post, whose own ⌘S is the window's. */
	function onkeydown(event: KeyboardEvent) {
		if (!(event.metaKey || event.ctrlKey) || (event.key !== 'Enter' && event.key.toLowerCase() !== 's')) return;
		event.preventDefault();
		event.stopPropagation();
		void editor?.save();
	}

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
	Everything opens in a new tab, so the writing stays where it is. Edit opens those series in the
	outliner in their place, and + begins another with the post on it.
-->
<PinnedPosts {pins} {find} {error} disabled={!ready || busy} onpin={(href) => void change('pin', href)} onunpin={(href) => void change('unpin', href)} />
<section class="series" aria-labelledby="{id}-series">
	<div class="head">
		<Heading size="label" id="{id}-series">Series</Heading>
		<span>
			{#if !opened && series.length}<Button variant="icon" size="sm" icon="pencil" label="Edit series" disabled={!ready || opening} onclick={() => edit()} />{/if}
			<Button variant="icon" size="sm" icon="plus" label="Add to a series" disabled={!ready || opening || saving} onclick={() => edit(true)} />
		</span>
	</div>
	{#if failure}<Notice tone="error">{failure}</Notice>{/if}
	{#if opened}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="editing" {onkeydown}>
			<SeriesEditor bind:this={editor} part rows={opened.rows} pool={opened.pool} tree={opened.tree} every={opened.every} current={opened.here} csrf={opened.csrf} demo={!!demo} keep={opened.keep} bind:changed bind:saving onsaved={took} oncombined={combined} />
			<div class="buttons">
				<Button variant="primary" size="sm" disabled={saving || !changed} onclick={() => editor?.save()}>{saving ? 'Saving…' : 'Save series'}</Button>
				<Button variant="quiet" size="sm" disabled={saving} onclick={close}>Cancel</Button>
			</div>
		</div>
	{:else if series.length}
		<SeriesSidebar {series} current={current ?? ''} writing />
	{/if}
</section>

<style>
	.series,
	.editing {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
	}

	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.head span,
	.buttons {
		display: flex;
		gap: var(--space-2);
	}
</style>
