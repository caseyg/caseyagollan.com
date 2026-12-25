<script lang="ts" module>
	import { createParts, Part, usePart, usePrimitive } from '@ui-sdk/svelte/primitive';
	import { sortableTree, type SortableTreeChange, type TreeReorderRow } from './sortable-tree';

	const { Row } = createParts(sortableTree, { row: 'div' });

	export type { SortableTreeChange, TreeReorderRow };
</script>

<script lang="ts">
	import { setContext, type Snippet } from 'svelte';
	import { createSubscriber } from 'svelte/reactivity';

	interface Props {
		/** Every row in reading order: its key and depth from 0. */
		rows: TreeReorderRow[];
		/** The selected row's key. */
		value?: string | null;
		/** Names the tree for assistive technology. */
		label: string;
		/** The deepest a row can go, from 0. */
		maxDepth?: number;
		onrows?: (rows: TreeReorderRow[], details: SortableTreeChange) => void;
		onselect?: (key: string | null) => void;
		/** What a row shows, given its key and depth. Give an element `data-drag-handle` for touch: a finger drags only from it, so the list still scrolls. */
		row: Snippet<[key: string, depth: number]>;
	}

	let { rows, value = null, label, maxDepth, onrows, onselect, row }: Props = $props();

	const id = $props.id();
	const handle = usePrimitive(sortableTree, () => ({
		id,
		rows,
		value,
		maxDepth,
		indent: 24,
		onRowsChange: (next: TreeReorderRow[], details: SortableTreeChange) => onrows?.(next, details),
		onValueChange: (next: string | null) => onselect?.(next)
	}));
	setContext(sortableTree, handle);
	const root = usePart(handle, 'root');
	// While a row is moving this is the draft, so the others make room as it goes.
	const follow = createSubscriber((update) => handle.instance.subscribe(update));
	const shown = $derived.by(() => {
		follow();
		// Read the props too, so a change from outside shows before the instance has it.
		void rows;
		return handle.api.tree.rows(handle.state);
	});
</script>

{#snippet items()}
	{#each shown as item (item.key)}
		<Row value={item.key} class="sortable-tree-row" style="--depth: {item.depth}">
			{@render row(item.key, item.depth)}
		</Row>
	{/each}
{/snippet}

{#if root.present}
	<Part tag="div" part={root} props={{ class: 'sortable-tree', 'aria-label': label, children: items }} />
{/if}

<style>
	:global(.sortable-tree) {
		display: grid;
		gap: 1px;
	}

	:global(.sortable-tree-row) {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 2.25rem;
		padding: var(--space-1) var(--space-2);
		padding-inline-start: calc(var(--space-2) + var(--depth, 0) * 1.5rem);
		border-radius: var(--radius-sm);
		cursor: grab;
		user-select: none;
		-webkit-user-select: none;
	}

	:global(.sortable-tree [data-drag-handle]) {
		touch-action: none;
	}

	:global(.sortable-tree-row:hover) {
		background: var(--surface-1);
	}

	:global(.sortable-tree-row[aria-selected='true']) {
		background: var(--surface-2);
	}

	:global(.sortable-tree-row:focus-visible) {
		outline: 2px solid var(--focus-ring);
		outline-offset: -2px;
	}

	:global(.sortable-tree-row[data-moving]) {
		opacity: 0.5;
	}

	:global(.sortable-tree-row[data-dragging]) {
		cursor: grabbing;
	}

	:global([data-drag-preview].sortable-tree-row) {
		background: var(--bg-primary);
		box-shadow: 0 0.75rem 2rem rgb(0 0 0 / 0.3);
		opacity: 1;
	}
</style>
