<script lang="ts">
	import Button from '../ui/Button.svelte';
	import Icon from '../ui/Icon.svelte';
	import Notice from '../ui/Notice.svelte';
	import SearchPick, { type SearchPickItem } from '../ui/SearchPick.svelte';
	import SortableTree, { type TreeReorderRow } from '../ui/SortableTree.svelte';
	import { MAX_OUTLINE_DEPTH, removeEntry, sameRef, type OutlineCandidate, type OutlineLine } from '$lib/tag-outline';

	interface Props {
		/** The outline being arranged, in reading order. */
		lines: OutlineLine[];
		/** What could go on it: drafts carrying the tag, the tags under it, its posts. */
		candidates?: OutlineCandidate[];
		/** Anything else that can be linked as related, found by searching: drafts, tags, series, posts. */
		others?: OutlineCandidate[];
		/** Names the tree for assistive technology. */
		label?: string;
		onlines?: (lines: OutlineLine[]) => void;
		/** Starts a draft with this title carrying the tag, answering it to put on the outline, or an error. */
		oncreate?: (title: string) => Promise<OutlineCandidate | string>;
	}

	let { lines, candidates = [], others = [], label = 'Outline', onlines, oncreate }: Props = $props();

	const KINDS = { draft: ['Drafts', 'drafts'], series: ['Series', 'list-ordered'], tag: ['Tags', 'hash'], post: ['Posts', 'article'] } as const;
	const kindOf = (one: OutlineCandidate) => one.kind ?? (one.draft ? 'draft' : one.ref.startsWith('/tags/') ? 'tag' : 'post');
	const item = (one: OutlineCandidate): SearchPickItem => {
		const [group, icon] = KINDS[kindOf(one)];
		return { value: one.ref, label: one.title || 'Untitled', icon, group };
	};

	// Lines taken off stay offered, so a removal can be put back.
	let removed = $state<OutlineCandidate[]>([]);
	const rows = $derived(lines.map((line) => ({ key: line.ref, depth: line.depth })));
	const byRef = $derived(new Map(lines.map((line) => [line.ref, line])));
	/** What carries the tag and isn't on the outline: listed before anything is typed, and added as a line of the outline. */
	const offered = $derived.by(() => {
		const on = new Set(lines.map((line) => sameRef(line.ref)));
		const seen = new Set<string>();
		return [...removed, ...candidates].filter((one) => {
			const key = sameRef(one.ref);
			if (on.has(key) || seen.has(key)) return false;
			seen.add(key);
			return true;
		});
	});
	/** Everything that can be found by typing: what carries the tag first, then anything else, which is added as related. */
	const findable = $derived.by(() => {
		const on = new Set(lines.map((line) => sameRef(line.ref)));
		const seen = new Set(offered.map((one) => sameRef(one.ref)));
		return [...offered, ...others.filter((one) => !on.has(sameRef(one.ref)) && !seen.has(sameRef(one.ref)) && seen.add(sameRef(one.ref)))];
	});
	const idle = $derived(offered.map(item));
	const found = $derived(findable.map(item));

	function add(ref: string) {
		const one = findable.find((candidate) => candidate.ref === ref);
		if (!one || lines.some((line) => sameRef(line.ref) === sameRef(ref))) return;
		const own = offered.some((candidate) => candidate.ref === ref);
		removed = removed.filter((candidate) => candidate.ref !== ref);
		onlines?.([...lines, { ref: one.ref, title: one.title, depth: 0, ...(own ? {} : { related: true }), ...(one.href ? { href: one.href } : {}), ...(one.draft ? { draft: true } : {}) }]);
	}

	let creating = $state(false);
	let failure = $state('');
	async function create(title: string) {
		if (!title || !oncreate || creating) return;
		creating = true;
		failure = '';
		const made = await oncreate(title);
		creating = false;
		if (typeof made === 'string') {
			failure = made;
			return;
		}
		onlines?.([...lines, { ref: made.ref, title: made.title, depth: 0, ...(made.href ? { href: made.href } : {}), draft: true }]);
	}

	// A press on a row's button is the button's, not the start of a drag (the tree listens on the row itself).
	function ownPress(element: HTMLElement) {
		const stop = (event: Event) => event.stopPropagation();
		element.addEventListener('pointerdown', stop);
		element.addEventListener('keydown', stop);
		return () => {
			element.removeEventListener('pointerdown', stop);
			element.removeEventListener('keydown', stop);
		};
	}

	function arrange(next: TreeReorderRow[]) {
		onlines?.(next.flatMap((row) => (byRef.has(row.key) ? [{ ...byRef.get(row.key)!, depth: row.depth }] : [])));
	}

	/** A line is part of the outline, or only related to it: linked beside it, out of its count and its order of reading. */
	function relate(ref: string) {
		onlines?.(lines.map((line) => {
			if (line.ref !== ref) return line;
			const { related, ...rest } = line;
			return related ? rest : { ...rest, related: true };
		}));
	}

	function remove(ref: string) {
		const index = lines.findIndex((line) => line.ref === ref);
		const line = lines[index];
		if (!line) return;
		if (!line.related) removed = [{ ref: line.ref, title: line.title, href: line.href, draft: line.draft }, ...removed];
		const kept = removeEntry(lines, index);
		onlines?.(kept.map((entry) => ({ ...byRef.get(entry.ref)!, depth: entry.depth })));
	}
</script>

<!-- A tag's outline for the owner: drag lines up, down and sideways to order and nest them, mark them related, take them off; one field adds what carries the tag, finds anything else, and starts a draft. -->
<div class="tag-series-editor">
	{#if lines.length}
		<SortableTree {label} {rows} maxDepth={MAX_OUTLINE_DEPTH} onrows={arrange}>
			{#snippet row(key)}
				{@const line = byRef.get(key)}
				<span class="handle" data-drag-handle aria-hidden="true"><Icon name="grip" size={16} /></span>
				{#if line?.draft}<span class="kind" title="Draft"><Icon name="drafts" size={14} /></span>{/if}
				{#if line?.href}<a class="title" class:draft={line.draft} href={line.href}>{line.title}</a>{:else}<span class="title" class:draft={line?.draft}>{line?.title}</span>{/if}
				<span class="buttons" {@attach ownPress}>
					<Button variant="icon" size="sm" icon="link" label="Related" pressed={!!line?.related} onclick={() => relate(key)} />
					<Button variant="icon" size="sm" icon="close" label="Take off the outline" onclick={() => remove(key)} />
				</span>
			{/snippet}
		</SortableTree>
	{/if}
	{#if found.length || oncreate}
		<SearchPick label="Add to outline" placeholder={creating ? 'Adding…' : 'Add to outline…'} icon="plus" items={found} {idle} limit={6} create={oncreate ? 'New draft' : undefined} createIcon="drafts" onpick={add} oncreate={create} />
	{/if}
	{#if failure}<Notice tone="error">{failure}</Notice>{/if}
</div>

<style>
	.tag-series-editor {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
		max-width: var(--measure);
	}

	.handle {
		display: inline-flex;
		color: var(--text-muted);
		cursor: grab;
		padding: var(--space-1);
		margin-inline-start: calc(-1 * var(--space-1));
	}

	.kind {
		display: inline-flex;
		color: var(--text-muted);
	}

	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--text-primary);
		text-decoration: none;
	}

	a.title:hover {
		text-decoration: underline;
	}

	.title.draft {
		color: var(--text-muted);
	}

	.buttons {
		display: inline-flex;
		flex: none;
	}
</style>
