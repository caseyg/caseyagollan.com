<script lang="ts">
	import ActionMenu, { type ActionItem } from '../ui/ActionMenu.svelte';
	import Button from '../ui/Button.svelte';
	import Icon from '../ui/Icon.svelte';
	import InlineForm from '../ui/InlineForm.svelte';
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
	const found = $derived.by<SearchPickItem[]>(() => {
		const on = new Set(lines.map((line) => sameRef(line.ref)));
		return others
			.filter((one) => !on.has(sameRef(one.ref)))
			.map((one) => {
				const [group, icon] = KINDS[one.kind ?? (one.draft ? 'draft' : 'post')];
				return { value: one.ref, label: one.title || 'Untitled', icon, group };
			});
	});

	function relate(ref: string) {
		const one = others.find((candidate) => candidate.ref === ref);
		if (!one || lines.some((line) => sameRef(line.ref) === sameRef(ref))) return;
		onlines?.([...lines, { ref: one.ref, title: one.title, depth: 0, related: true, ...(one.href ? { href: one.href } : {}), ...(one.draft ? { draft: true } : {}) }]);
	}

	let fresh = $state('');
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
		fresh = '';
		onlines?.([...lines, { ref: made.ref, title: made.title, depth: 0, ...(made.href ? { href: made.href } : {}), draft: true }]);
	}

	// Lines taken off stay offered, so a removal can be put back.
	let removed = $state<OutlineCandidate[]>([]);
	const rows = $derived(lines.map((line) => ({ key: line.ref, depth: line.depth })));
	const byRef = $derived(new Map(lines.map((line) => [line.ref, line])));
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
	const items = $derived<ActionItem[]>(
		offered.map((one) => ({
			value: one.ref,
			label: one.title || 'Untitled',
			icon: one.draft ? 'drafts' : one.ref.startsWith('/tags/') ? 'hash' : 'article',
			group: one.draft ? 'Drafts' : one.ref.startsWith('/tags/') ? 'Tags' : 'Posts'
		}))
	);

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

	function add(ref: string) {
		const one = offered.find((candidate) => candidate.ref === ref);
		if (!one) return;
		removed = removed.filter((candidate) => candidate.ref !== ref);
		onlines?.([...lines, { ref: one.ref, title: one.title, depth: 0, ...(one.href ? { href: one.href } : {}), ...(one.draft ? { draft: true } : {}) }]);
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

<!-- A tag's outline for the owner: drag lines up, down and sideways to order and nest them, take them off, add drafts and posts carrying the tag. -->
<div class="tag-series-editor">
	{#if lines.length}
		<SortableTree {label} {rows} maxDepth={MAX_OUTLINE_DEPTH} onrows={arrange}>
			{#snippet row(key)}
				{@const line = byRef.get(key)}
				<span class="handle" data-drag-handle aria-hidden="true"><Icon name="grip" size={16} /></span>
				{#if line?.related}<span class="kind" title="Related"><Icon name="link" size={14} /></span>{:else if line?.draft}<span class="kind" title="Draft"><Icon name="drafts" size={14} /></span>{/if}
				{#if line?.href}<a class="title" class:draft={line.draft} href={line.href}>{line.title}</a>{:else}<span class="title" class:draft={line?.draft}>{line?.title}</span>{/if}
				<span class="remove" {@attach ownPress}><Button variant="icon" size="sm" icon="close" label="Take off the outline" onclick={() => remove(key)} /></span>
			{/snippet}
		</SortableTree>
	{/if}
	{#if oncreate}
		<InlineForm label="New draft" name="title" hideLabel placeholder="New draft" buttonLabel="Add" busyLabel="Adding…" busy={creating} error={failure} bind:value={fresh} onsubmit={(title) => create(title)} />
	{/if}
	{#if items.length || found.length}
		<div class="add">
			{#if items.length}<ActionMenu label="Add" icon="plus" {items} onaction={add} />{/if}
			{#if found.length}<div class="relate"><SearchPick label="Add related" placeholder="Add related…" items={found} icon="link" onpick={relate} /></div>{/if}
		</div>
	{/if}
</div>

<style>
	.tag-series-editor {
		display: grid;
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

	.remove {
		display: inline-flex;
	}

	.add {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.relate {
		flex: 1;
		min-width: min(16rem, 100%);
	}
</style>
