<script lang="ts" module>
	import { createParts, Part, usePart, usePrimitive } from '@ui-sdk/svelte/primitive';
	import { sortableList, type SortableListChange } from './sortable-list';

	const { Item, Handle } = createParts(sortableList, { item: 'li', handle: 'button' });

	export type { SortableListChange };
</script>

<script lang="ts">
	import { setContext, type Snippet } from 'svelte';
	import { createSubscriber } from 'svelte/reactivity';
	import Icon from './Icon.svelte';

	interface Props {
		/** Every item's key, in the order shown. */
		order: string[];
		/** Names the list for assistive technology. */
		label: string;
		/** Keys of items that can't be moved: their handle is faded and does nothing. */
		locked?: string[];
		/** Keys of headings among the items: they stay where they are and have no handle, and items move past them. */
		headings?: string[];
		/** How many items at the top, headings among them, keep their order: they can only be dropped onto another, and none is moved in among them. */
		fixedTop?: number;
		/** The name an item is moved by, for its handle's label and what screen readers hear. */
		name?: (key: string) => string | undefined;
		/** A move was dropped: the whole new order, and the key that moved. */
		onorder?: (order: string[], key: string, details: SortableListChange) => void;
		/** An item was dropped onto another, not between two: the order stays. Leave out for a list that is only sorted. */
		oncombine?: (key: string, onto: string) => void;
		/** Whether an item can be dropped onto another; headings never can. */
		combinable?: (key: string, onto: string) => boolean;
		/** What an item shows beside its handle. */
		item: Snippet<[key: string]>;
	}

	let { order, label, locked: held = [], headings = [], fixedTop, name, onorder, oncombine, combinable, item }: Props = $props();

	const id = $props.id();
	const locked = $derived([...held, ...headings]);
	const handle = usePrimitive(sortableList, () => ({
		id,
		order,
		locked,
		fixedTop,
		label: name,
		onOrderChange: (next: string[], details: SortableListChange) => {
			const moved = movedKey(order, next, locked);
			if (moved) onorder?.(next, moved, details);
		},
		onCombine: oncombine,
		canCombine: (key: string, onto: string) => !headings.includes(onto) && (combinable?.(key, onto) ?? true)
	}));
	setContext(sortableList, handle);
	const root = usePart(handle, 'root');
	// While an item moves this is the draft, so the others make room as it goes.
	const follow = createSubscriber((update) => handle.instance.subscribe(update));
	const shown = $derived.by(() => {
		follow();
		void order;
		return handle.api.reorder.order(handle.state);
	});

	// Moving an item's element takes the focus off its handle, and the next arrow would go nowhere: put it back.
	let focused: HTMLElement | null = null;
	$effect.pre(() => {
		void shown;
		const active = document.activeElement;
		focused = active instanceof HTMLElement && active.matches('.sortable-list-handle') ? active : null;
	});
	$effect(() => {
		void shown;
		if (focused?.isConnected && document.activeElement !== focused) focused.focus({ preventScroll: true });
	});

	/** The key that moved: taken out of both orders, the rest agree. Of two swapped neighbours, one that may move. */
	function movedKey(before: readonly string[], after: readonly string[], fixed: readonly string[]): string | undefined {
		const without = (list: readonly string[], key: string) => list.filter((one) => one !== key).join('\u0000');
		const found = after.filter((key, index) => key !== before[index] && without(before, key) === without(after, key));
		return found.find((key) => !fixed.includes(key)) ?? found[0];
	}
</script>

{#snippet items()}
	{#each shown as key (key)}
		<Item value={key} class="sortable-list-item">
			{#if !headings.includes(key)}<Handle value={key} class="sortable-list-handle"><Icon name="grip" size={16} /></Handle>{/if}
			{@render item(key)}
		</Item>
	{/each}
{/snippet}

<!--
	A list put in order by hand: each item has a grip that drags it, or picks it up with Space for the
	arrows to move. With `oncombine`, an item can also be dropped onto another. The item itself keeps its own links and buttons. Storybook `Primitives/SortableList`.
-->
{#if root.present}
	<Part tag="ul" part={root} props={{ class: 'sortable-list', 'aria-label': label, children: items }} />
{/if}

<style>
	:global(.sortable-list) {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	:global(.sortable-list-item) {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		border-radius: var(--radius-sm);
	}

	:global(.sortable-list-handle) {
		display: inline-grid;
		flex: none;
		place-items: center;
		width: 1.5rem;
		height: 1.75rem;
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text-muted);
		cursor: grab;
		touch-action: none;
	}

	:global(.sortable-list-handle:hover) {
		background: var(--surface-2);
		color: var(--text-primary);
	}

	:global(.sortable-list-handle:focus-visible) {
		outline: 2px solid var(--focus-ring);
		outline-offset: -2px;
	}

	:global(.sortable-list-handle[data-locked]) {
		opacity: 0.3;
		cursor: default;
	}

	:global(.sortable-list-item[data-moving]) {
		opacity: 0.5;
	}

	:global(.sortable-list-item[data-onto]) {
		background: var(--accent);
		color: var(--text-primary);
	}

	:global(.sortable-list-item[data-dragging]),
	:global(.sortable-list-item[data-dragging] .sortable-list-handle) {
		cursor: grabbing;
	}

	:global([data-drag-preview].sortable-list-item) {
		/* The copy carries the item's own see-through background inline. */
		background: var(--bg-primary) !important;
		box-shadow: 0 0.75rem 2rem rgb(0 0 0 / 0.3);
		opacity: 1;
	}

	/* Hangs below the item it would drop onto, so both can be read. */
	:global([data-drag-preview][data-onto].sortable-list-item) {
		transform: translate(var(--space-5), 80%);
	}
</style>
