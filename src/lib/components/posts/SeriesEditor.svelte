<script lang="ts">
	import { untrack } from 'svelte';
	import { browser } from '$app/environment';
	import { Notice } from '$lib/components/ui';
	import { keepTitles, withKeptTitles } from '$lib/kept-titles';
	import { combinedPool, combinedRows, editOver, fromNested, linkedLine, nestedRows, newTitles, savedLines, seriesChange, seriesParts, titled, withDrafts, type SeriesPart } from '$lib/series-outliner/rows';
	import { draftRef, sameRef, type CombinedDrafts, type NewTitle, type OutlineCandidate, type OutlineLine, type SeriesOutline } from '$lib/tag-outline';
	import { sameTags, tagAncestors, tagChildren, tagEntry, tagKey, tagsOver, tagSummary, takeSteps, withStep, type NestedTag, type TagChange, type TagStep, type TagTree } from '$lib/tag-tree';
	import SeriesDetails from './SeriesDetails.svelte';
	import SeriesOutliner from './SeriesOutliner.svelte';

	interface Props {
		/** The series as one document, as they were read (`seriesRows`). */
		rows: OutlineLine[];
		/** Everything a line can link. */
		pool: OutlineCandidate[];
		/** The tags as they were read. */
		tree: TagTree;
		/** What saving needs. */
		csrf?: string;
		/** Saves stay on the page, for Storybook and `?owner=demo`. */
		demo?: boolean;
		/** The name this browser keeps the edit under until it is saved. */
		keep: string;
		/** `rows` are only some of the series, always shown flat and small: naming one of `every` brings it in, and their order among the rest is left alone. */
		part?: boolean;
		every?: SeriesOutline[];
		/** What is being written beside them, put on each series brought in. */
		current?: OutlineCandidate;
		view?: string;
		changed?: boolean;
		saving?: boolean;
		/** The series as saved. */
		onsaved?: (series: SeriesPart[]) => void;
		/** Two drafts were made one, which is saved already. */
		oncombined?: (change: CombinedDrafts<OutlineLine>) => void;
	}

	let { rows: built, pool: links, tree: builtTree, csrf = '', demo = false, keep, part = false, every = [], current, view = $bindable('flat'), changed = $bindable(false), saving = $bindable(false), onsaved, oncombined }: Props = $props();

	/** Which way this browser last looked at them. */
	const VIEW = 'series-view';

	let before = $state.raw<OutlineLine[]>(untrack(() => latest(built)));
	let saved = $state.raw<TagTree>(untrack(() => builtTree));
	const start = begin();
	let rows = $state.raw<OutlineLine[]>(start.rows);
	/** What changed about the tags before the document was last drawn, and since then how the nested one has them. */
	let steps = $state.raw<TagStep[]>(start.steps);
	let nesting = $state.raw<NestedTag[]>();
	const settled = $derived(takeSteps(saved, steps));
	const tree = $derived(nesting ? takeSteps(settled, [{ nesting }]) : settled);
	view = startView();
	/** The document as this view opened with it, and the series it was drawn from. */
	let opened = $state.raw(open());
	let pool = $state.raw<OutlineCandidate[]>(untrack(() => latest(links)));
	let outliner = $state<SeriesOutliner>();
	let failure = $state('');

	/** With the titles posts were given here lately, until the site is built with them. */
	function latest<T extends OutlineLine | OutlineCandidate>(rows: T[]): T[] {
		return browser && !demo ? withKeptTitles(rows) : rows;
	}
	function begin(): { rows: OutlineLine[]; steps: TagStep[] } {
		if (!browser || demo) return { rows: before, steps: [] };
		try {
			const kept = JSON.parse(localStorage.getItem(keep) ?? 'null') as { before: OutlineLine[]; rows: OutlineLine[]; steps?: TagStep[] } | null;
			return kept ? { rows: editOver(before, kept.before, kept.rows), steps: kept.steps ?? [] } : { rows: before, steps: [] };
		} catch {
			return { rows: before, steps: [] };
		}
	}
	function startView() {
		if (part) return 'flat';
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
	export function show(next: string) {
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
	const differs = $derived(!!change || moved || loose || unnamed);
	$effect(() => {
		changed = differs;
	});

	$effect(() => {
		if (!demo) store(keep, differs ? { before, rows, ...(moved ? { steps: taken() } : {}) } : null);
	});

	/** Words that are drafts now, linked, and offered from now on. */
	function link(made: OutlineCandidate[]) {
		pool = [...made, ...pool.filter((one) => !made.some((draft) => draft.ref === one.ref))];
		outliner?.link(made);
	}
	/** Posts and drafts saved under these titles. */
	function renamed(titles: NewTitle[]) {
		before = titled(before, titles);
		pool = titled(pool, titles);
		outliner?.saved(titles);
		if (!demo) keepTitles(titles);
	}

	/** Two drafts made one, on what was saved as on what is being edited: the outliner has it from here. */
	let combinations: CombinedDrafts<OutlineLine>[] = [];
	function combined(change: CombinedDrafts<OutlineLine>) {
		const next = combinedRows(before, change);
		const was = seriesParts(before).parts;
		if (!demo) seriesParts(next).parts.forEach(({ tag, lines }, index) => {
			if (JSON.stringify(lines) !== JSON.stringify(was[index]?.lines)) store(`outline-saved:${tag.toLowerCase()}`, { lines: savedLines(lines), at: Date.now() });
		});
		before = next;
		pool = combinedPool(pool, change);
		combinations = [...combinations, change];
		oncombined?.(change);
	}

	/** The tags as saved; what changed about them meanwhile stays to be saved. */
	function settle(tree: TagTree, sent: TagStep[]) {
		saved = tree;
		steps = steps === sent ? [] : steps;
	}

	/** With only some of the series here: one there is already, named here, comes in with its lines and what is being written. */
	function lines(tag: string): OutlineLine[] {
		const held = every.find((one) => tagKey(one.tag) === tagKey(tag))?.lines;
		return held ? [...combinations.reduce(combinedRows, latest(held)), ...(current && !held.some((line) => sameRef(line.ref) === sameRef(current.ref)) ? [linkedLine(current, 0)] : [])] : [];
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

	/** Drops the edit, for an editor about to be closed. */
	export function drop() {
		rows = before;
		steps = [];
		nesting = undefined;
		store(keep, null);
	}

	/** Puts a new series after the last, its name to be typed; with `having`, this line already under it. */
	export function add(having?: OutlineCandidate) {
		outliner?.add(having ? [linkedLine(having, 0)] : []);
	}

	/** Save: every change since the last one, as one commit and one rebuild. */
	export async function save() {
		if (saving) return;
		outliner?.settle();
		if (!differs) return;
		failure = '';
		if (loose || unnamed) {
			failure = loose ? 'The first lines aren’t in a series.' : 'A series has no name yet.';
			return;
		}
		const sent = rows;
		const sentTree = tree;
		const sentSteps = steps;
		const series = change?.series ?? [];
		const titles = newTitles(sent);
		if (demo) {
			const made = series.flatMap((one) => one.entries).filter((entry) => !entry.ref).map(({ title }): OutlineCandidate => ({ ref: draftRef(`demo-${title.replace(/[^\w-]+/g, '-')}`), title, draft: true, kind: 'draft', named: title }));
			before = withDrafts(sent, made);
			renamed(titles);
			settle(sentTree, sentSteps);
			link(made);
			onsaved?.(seriesParts(before).parts.map((part) => ({ ...part, lines: savedLines(part.lines) })));
			return;
		}
		saving = true;
		try {
			const response = await fetch('/api/tags', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify({ action: 'series', series, ...(change?.order && !part ? { order: change.order } : {}), ...(moved ? { steps: taken() } : {}), ...(titles.length ? { titles } : {}) }) });
			const answer = (await response.json().catch(() => ({}))) as { error?: string; made?: OutlineCandidate[]; tags?: { name: string; html: string; children: string[] }[] };
			const made = answer.made ?? [];
			if (response.ok) {
				// Their pages show them from here until the rebuild carries them there.
				const { parts } = seriesParts(withDrafts(sent, made));
				for (const { tag } of series) {
					const key = tag.toLowerCase();
					store(`outline-saved:${key}`, { lines: savedLines(parts.find((part) => part.tag.toLowerCase() === key)?.lines ?? []), at: Date.now() });
				}
				before = withDrafts(sent, made);
				renamed(titles);
				settle(sentTree, sentSteps);
				for (const { name, html, children } of answer.tags ?? []) store(`tag-saved:${tagKey(name)}`, { name, html, children, at: Date.now() });
			}
			link(made);
			if (!response.ok) throw new Error(answer.error ?? 'The series weren’t saved. Try again in a moment.');
			onsaved?.(seriesParts(before).parts.map((part) => ({ ...part, lines: savedLines(part.lines) })));
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The series weren’t saved. Try again in a moment.';
		} finally {
			saving = false;
		}
	}
</script>

<!--
	Series edited as one document, with what their tags say and where they sit, all saved at once:
	every series on `/tags/edit/series`, or (`part`) those a post is in, beside its editor. The page
	draws the buttons: `save`, `show` and `add` are called on it.
-->
{#if failure}<Notice tone="error">{failure}</Notice>{/if}
{#key opened}
	<SeriesOutliner bind:this={outliner} lines={opened.lines} {pool} nest={view === 'nested'} small={part} pull={part ? lines : undefined} label="Series" {about} ondetails={(tag, anchor) => (detailed = { tag, anchor, tree })} onlines={edited} oncombined={combined} {csrf} {demo} writing={current?.ref} />
{/key}
{#if detailed}
	{@const key = tagKey(detailed.tag)}
	<SeriesDetails tag={detailed.tag} description={tagEntry(tree, key)?.description} subtags={tagChildren(tree, key).map((one) => one.name)} parent={tagAncestors(tree, key).at(-1)?.name} {suggestions} anchor={detailed.anchor} bind:open={() => true, (open) => { if (!open) closeDetails(); }} onchange={changeTag} />
{/if}
