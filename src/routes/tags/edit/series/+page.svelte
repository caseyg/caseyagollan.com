<script lang="ts">
	import { untrack } from 'svelte';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import SeriesDetails from '$lib/components/posts/SeriesDetails.svelte';
	import SeriesOutliner from '$lib/components/posts/SeriesOutliner.svelte';
	import { TAGS_CRUMB } from '$lib/components/posts/trail';
	import { Button, Notice, Page, PageHeader, SegmentedPill } from '$lib/components/ui';
	import { editOver, fromNested, nestedRows, seriesChange, seriesParts, withDrafts } from '$lib/series-outliner/rows';
	import { draftRef, type OutlineCandidate, type OutlineLine } from '$lib/tag-outline';
	import { sameTags, tagAncestors, tagChildren, tagEntry, tagKey, tagsOver, tagSummary, takeSteps, withStep, type NestedTag, type TagChange, type TagStep, type TagTree } from '$lib/tag-tree';
	import type { PageData } from './$types';
	import { browser } from '$app/environment';

	let { data }: { data: PageData } = $props();

	/** This browser's copy of an edit not yet saved, with what it was an edit of. */
	const KEPT = 'series-kept';
	/** Which way this browser last looked at them. */
	const VIEW = 'series-view';
	const signedIn = untrack(() => data.signedIn);
	const demo = untrack(() => data.signedIn && data.demo);

	let before = $state.raw<OutlineLine[]>(untrack(() => (data.signedIn ? data.rows : [])));
	let saved = $state.raw<TagTree>(untrack(() => (data.signedIn ? data.tree : { tags: [], hidden: [], renamed: {} })));
	const start = begin();
	let rows = $state.raw<OutlineLine[]>(start.rows);
	/** What changed about the tags before the document was last drawn, and since then how the nested one has them. */
	let steps = $state.raw<TagStep[]>(start.steps);
	let nesting = $state.raw<NestedTag[]>();
	const settled = $derived(takeSteps(saved, steps));
	const tree = $derived(nesting ? takeSteps(settled, [{ nesting }]) : settled);
	let view = $state<string>(startView());
	/** The document as this view opened with it, and the series it was drawn from. */
	let opened = $state.raw(open());
	let pool = $state.raw<OutlineCandidate[]>(untrack(() => (data.signedIn ? data.pool : [])));
	let outliner = $state<SeriesOutliner>();
	let saving = $state(false);
	let failure = $state('');

	function begin(): { rows: OutlineLine[]; steps: TagStep[] } {
		if (!browser || !signedIn || demo) return { rows: before, steps: [] };
		try {
			const kept = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as { before: OutlineLine[]; rows: OutlineLine[]; steps?: TagStep[] } | null;
			return kept ? { rows: editOver(before, kept.before, kept.rows), steps: kept.steps ?? [] } : { rows: before, steps: [] };
		} catch {
			return { rows: before, steps: [] };
		}
	}
	function startView() {
		try {
			return browser && localStorage.getItem(VIEW) === 'nested' ? 'nested' : 'flat';
		} catch {
			return 'flat';
		}
	}
	function open() {
		return { from: rows, lines: view === 'nested' ? nestedRows(rows, tree) : rows };
	}
	const taken = () => (nesting && !sameTags(tree, settled) ? [...steps, { nesting }] : steps);
	/** The document drawn again from the edit as it stands. */
	function redraw() {
		steps = taken();
		nesting = undefined;
		opened = open();
	}
	/** Series one after another, or each under the tags it is under. The edit goes along. */
	function show(next: string) {
		view = next;
		redraw();
		store(VIEW, next);
	}
	function edited(lines: OutlineLine[]) {
		if (view === 'nested') ({ rows, nesting } = fromNested(lines, opened.from, settled));
		else rows = lines;
	}
	function store(name: string, value: unknown) {
		try {
			if (value === null) localStorage.removeItem(name);
			else localStorage.setItem(name, JSON.stringify(value));
		} catch {
			/* Private browsing: nothing kept. */
		}
	}

	const loose = $derived(seriesParts(rows).loose.length > 0);
	const change = $derived(seriesChange(before, rows));
	const moved = $derived(!sameTags(tree, saved));
	const unnamed = $derived(seriesParts(rows).parts.some((part) => !part.tag && part.lines.length));
	const changed = $derived(!!change || moved || loose || unnamed);
	const back = demo ? '/tags?owner=demo' : '/tags';

	$effect(() => {
		if (signedIn && !demo) store(KEPT, changed ? { before, rows, ...(moved ? { steps: taken() } : {}) } : null);
	});

	/** Words that are drafts now, linked, and offered from now on. */
	function link(made: OutlineCandidate[]) {
		pool = [...made, ...pool.filter((one) => !made.some((draft) => draft.ref === one.ref))];
		outliner?.link(made);
	}

	/** The tags as saved; what changed about them meanwhile stays to be saved. */
	function settle(tree: TagTree, sent: TagStep[]) {
		saved = tree;
		steps = steps === sent ? [] : steps;
	}

	/* A series' description, subtags and the tag it is under. */
	let detailed = $state.raw<{ tag: string; anchor: HTMLElement; tree: TagTree } | null>(null);
	const suggestions = $derived([...new Map([...tree.tags.map((tag) => tag.name), ...pool.filter((one) => one.ref.startsWith('/tags/')).map((one) => one.title.replace(/^#/, ''))].map((tag) => [tagKey(tag), tag])).values()]);
	function changeTag(change: TagChange) {
		steps = withStep(taken(), change);
		nesting = undefined;
	}
	function closeDetails() {
		const was = detailed?.tree;
		detailed = null;
		// Nested, the document is drawn from where the tags sit.
		if (view === 'nested' && was && !sameTags(tree, was)) redraw();
	}

	const about = $derived.by(() => {
		const now = tree;
		const drawn = new Set(view === 'nested' ? tagsOver(now, seriesParts(rows).parts.map((part) => part.tag)).map((one) => tagKey(one.name)) : []);
		return (tag: string, bare: boolean) => {
			const key = tagKey(tag);
			const over = view === 'nested' ? [] : tagAncestors(now, key).map((one) => `#${one.name}`);
			const under = tagChildren(now, key).filter((one) => !drawn.has(tagKey(one.name))).map((one) => `#${one.name}`);
			const sits = [over.length ? `Under ${over.join(' / ')}` : '', under.length ? `Subtags ${under.slice(0, 6).join(' ')}${under.length > 6 ? ` +${under.length - 6}` : ''}` : ''].filter(Boolean).join(' · ');
			return [tagSummary(tagEntry(now, key)?.description ?? '') || (bare ? '' : 'Description'), sits].filter(Boolean).join('\n');
		};
	});

	/** Save: every change since the last one, as one commit and one rebuild. */
	async function save() {
		if (!data.signedIn || saving || !changed) return;
		failure = '';
		if (loose || unnamed) {
			failure = loose ? 'The first lines aren’t in a series.' : 'A series has no name yet.';
			return;
		}
		const sent = rows;
		const sentTree = tree;
		const sentSteps = steps;
		const series = change?.series ?? [];
		if (demo) {
			const made = series.flatMap((one) => one.entries).filter((entry) => !entry.ref).map(({ title }): OutlineCandidate => ({ ref: draftRef(`demo-${title.replace(/[^\w-]+/g, '-')}`), title, draft: true, kind: 'draft' }));
			before = withDrafts(sent, made);
			settle(sentTree, sentSteps);
			link(made);
			return;
		}
		saving = true;
		try {
			const response = await fetch('/api/tags', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': data.csrf }, body: JSON.stringify({ action: 'series', series, ...change, ...(moved ? { steps: taken() } : {}) }) });
			const answer = (await response.json().catch(() => ({}))) as { error?: string; made?: OutlineCandidate[]; tags?: { name: string; html: string; children: string[] }[] };
			const made = answer.made ?? [];
			if (response.ok) {
				// Their pages show them from here until the rebuild carries them there.
				const { parts } = seriesParts(withDrafts(sent, made));
				for (const { tag } of series) {
					const key = tag.toLowerCase();
					store(`outline-saved:${key}`, { lines: parts.find((part) => part.tag.toLowerCase() === key)?.lines ?? [], at: Date.now() });
				}
				before = withDrafts(sent, made);
				settle(sentTree, sentSteps);
				for (const { name, html, children } of answer.tags ?? []) store(`tag-saved:${tagKey(name)}`, { name, html, children, at: Date.now() });
			}
			link(made);
			if (!response.ok) throw new Error(answer.error ?? 'The series weren’t saved. Try again in a moment.');
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The series weren’t saved. Try again in a moment.';
		} finally {
			saving = false;
		}
	}

	function onkeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && (event.key.toLowerCase() === 's' || event.key === 'Enter')) {
			event.preventDefault();
			void save();
		}
	}
</script>

<svelte:head><title>Edit series · Casey Gollan</title></svelte:head>
<svelte:window {onkeydown} />

<Page as="main" class="series-edit">
	{#if !data.signedIn}
		<PageHeader trail={[TAGS_CRUMB]} />
		<OwnerSignIn title="Sign in to edit series" />
	{:else}
		<ComposerBar close={{ href: back, label: 'Close' }} title="Series" icon="list-ordered">
			{#snippet tools()}
				<SegmentedPill segments={[{ label: 'Flat', value: 'flat' }, { label: 'Nested', value: 'nested' }]} size="md" tone="quiet" label="Series" value={view} onValueChange={show} />
			{/snippet}
			{#snippet actions()}
				<Button variant="primary" disabled={saving || !changed} onclick={save}>{saving ? 'Saving…' : changed ? 'Save' : 'Saved'}</Button>
			{/snippet}
		</ComposerBar>
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		{#key opened}
			<SeriesOutliner bind:this={outliner} lines={opened.lines} {pool} nest={view === 'nested'} label="Series" {about} ondetails={(tag, anchor) => (detailed = { tag, anchor, tree })} onlines={edited} />
		{/key}
		{#if detailed}
			{@const key = tagKey(detailed.tag)}
			<SeriesDetails tag={detailed.tag} description={tagEntry(tree, key)?.description} subtags={tagChildren(tree, key).map((one) => one.name)} parent={tagAncestors(tree, key).at(-1)?.name} {suggestions} anchor={detailed.anchor} bind:open={() => true, (open) => { if (!open) closeDetails(); }} onchange={changeTag} />
		{/if}
	{/if}
</Page>

<style>
	:global(.page.series-edit) {
		padding-top: var(--space-6);
	}
</style>
