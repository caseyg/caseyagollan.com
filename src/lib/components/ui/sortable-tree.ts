import { createChange, createRovingFocus, createTreeReorder, definePrimitive, type ChangeDetails, type TreeReorderDraft, type TreeReorderRow } from '@ui-sdk/core';

export type { TreeReorderRow } from '@ui-sdk/core';

/** Where a row went, as `createTreeReorder` reports it. */
export type SortableTreeChange = ChangeDetails<'drag' | 'move-key' | 'imperative'> & { key: string; parent: string | null; index: number };

export interface SortableTreeOptions {
	/** Every row in reading order, each with its key and depth from 0. */
	rows?: TreeReorderRow[];
	defaultRows?: TreeReorderRow[];
	onRowsChange?: (rows: TreeReorderRow[], details: SortableTreeChange) => void;
	/** The selected row's key. Selection follows focus, as in a file list beside its preview. */
	value?: string | null;
	defaultValue?: string | null;
	onValueChange?: (value: string | null, details: ChangeDetails<'item-press' | 'list-navigation'>) => void;
	/** The deepest a row can go, from 0. */
	maxDepth?: number;
	/** CSS pixels a drag goes sideways for each level. */
	indent?: number;
}

/**
 * A tree whose rows are dragged to reorder and nest them, or moved with the keyboard: the rows are
 * treeitems at their `aria-level` in one flat list. Arrows move between rows and select the one
 * reached; Space or Enter picks a row up with everything under it, then Up and Down place it, Left
 * and Right take it out a level or in one, Space or Enter drops it and Escape puts it back.
 */
export const sortableTree = definePrimitive({
	name: 'sortable-tree',
	options: {
		rows: 'list',
		defaultRows: 'list',
		onRowsChange: 'callback',
		value: 'value',
		defaultValue: 'value',
		onValueChange: 'callback',
		maxDepth: 'number',
		indent: 'number'
	},
	controlled: ['rows', 'value'],
	state: (options: SortableTreeOptions) => ({
		rows: options.rows ?? options.defaultRows ?? [],
		value: options.value ?? options.defaultValue ?? null,
		focused: null as string | null,
		moving: null as TreeReorderDraft | null
	}),
	sync: (options) => ({
		...(options.rows === undefined ? {} : { rows: options.rows }),
		...(options.value === undefined ? {} : { value: options.value })
	}),
	api: (context) => {
		const change = createChange(context);
		const tree = createTreeReorder(context, {
			key: 'rows',
			draft: 'moving',
			set: (value, details) => change('rows', value, details),
			indent: () => context.options().indent ?? 24,
			maxDepth: () => context.options().maxDepth ?? Infinity,
			preview: true
		});
		const roving = createRovingFocus(context, {
			slot: 'row',
			key: 'focused',
			preferred: (row) => row.key === context.store.get().value,
			claims: (state, row) => (state.value ? row.key === state.value : true)
		});
		return {
			tree,
			roving,
			select: (key: string, event?: Event, reason: 'item-press' | 'list-navigation' = 'item-press') => {
				if (context.store.get().value !== key) change('value', key, { reason, event });
			}
		};
	},
	slots: (slot) => ({
		root: slot({
			attrs: () => ({ role: 'tree' })
		}),
		row: slot<{ value: string }>({
			props: { value: 'string' },
			attrs: (state, part) => {
				const rows = part.api.tree.rows(state);
				const index = rows.findIndex((row) => row.key === part.key);
				const row = rows[index];
				const depth = row?.depth ?? 0;
				// Siblings: the rows at this depth under the same parent.
				let start = index, end = index;
				while (start > 0 && rows[start - 1].depth >= depth) start--;
				while (end < rows.length - 1 && rows[end + 1].depth >= depth) end++;
				const siblings = rows.slice(start, end + 1).filter((one) => one.depth === depth);
				const parent = index + 1 < rows.length && rows[index + 1].depth > depth;
				return {
					role: 'treeitem',
					'aria-level': String(depth + 1),
					'aria-posinset': String(siblings.findIndex((one) => one.key === part.key) + 1),
					'aria-setsize': String(siblings.length),
					'aria-selected': String(state.value === part.key),
					'aria-expanded': parent ? 'true' : undefined,
					tabindex: part.api.roving.tabIndex(state, part),
					'data-depth': String(depth),
					'data-moving': part.api.tree.moving(state, part.key) ? '' : undefined,
					'data-dragging': part.api.tree.dragging(state, part.key) ? '' : undefined
				};
			},
			press: ({ api, key }, event) => api.select(key, event),
			on: {
				keydown: (event, { el, api, key }) => {
					if (api.tree.keydown(event, key)) return;
					const moved = el ? api.roving.keydown(event, el) : undefined;
					if (moved && moved.key !== moved.from) api.select(moved.key, event, 'list-navigation');
				},
				// A finger on the row scrolls the page; a finger on its handle drags it. A mouse drags from anywhere.
				pointerdown: (event, { api, key }) => {
					if (event.pointerType !== 'mouse' && !(event.target as Element | null)?.closest?.('[data-drag-handle]')) return;
					api.tree.pointerdown(event, key);
				}
			},
			bind: (el, part) => {
				const cleanups = [part.api.roving.bind(el, part), part.api.tree.bind(el, part.key)];
				return () => cleanups.forEach((cleanup) => cleanup());
			}
		})
	}),
	agent: { actions: ['select'] }
});
