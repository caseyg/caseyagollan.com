import { createChange, createReorder, definePrimitive, type ChangeDetails, type ReorderDraft } from '@ui-sdk/core';

/** Why the order changed: a drag, the keyboard, or a call from code. */
export type SortableListChange = ChangeDetails<'drag' | 'move-key' | 'imperative'>;

export interface SortableListOptions {
	/** Every item's key, in the order shown. */
	order?: string[];
	defaultOrder?: string[];
	onOrderChange?: (order: string[], details: SortableListChange) => void;
	/** Keys of items that stay where they are; the others still move past them. */
	locked?: string[];
	/** The name screen readers hear for an item. */
	label?: (key: string) => string | undefined;
}

/**
 * A list whose items are dragged into another order by a handle, or moved with the keyboard from
 * it: Space or Enter on the handle picks the item up, the arrows (Home, End) move it, Space or Enter
 * drops it and Escape puts it back. The handle is the item's only control for moving, so an item
 * can hold links and buttons of its own; a finger on the rest of the item scrolls the page.
 */
export const sortableList = definePrimitive({
	name: 'sortable-list',
	options: {
		order: 'list',
		defaultOrder: 'list',
		onOrderChange: 'callback',
		locked: 'list',
		label: 'callback'
	},
	controlled: ['order'],
	state: (options: SortableListOptions) => ({
		order: options.order ?? options.defaultOrder ?? [],
		locked: options.locked ?? [],
		moving: null as ReorderDraft | null
	}),
	sync: (options) => ({ ...(options.order === undefined ? {} : { order: options.order }), locked: options.locked ?? [] }),
	api: (context) => {
		const change = createChange(context);
		const reorder = createReorder(context, {
			slot: 'item',
			key: 'order',
			draft: 'moving',
			set: (value, details) => change('order', value, details),
			disabled: (item) => context.store.get().locked.includes(item.key),
			label: (key) => context.options().label?.(key),
			preview: true
		});
		/** The name an item is moved by, for its handle and what screen readers hear. */
		const name = (key: string) => context.options().label?.(key) ?? key;
		return { reorder, name };
	},
	slots: (slot) => ({
		root: slot({
			attrs: () => ({ role: 'list', 'aria-roledescription': 'sortable list' })
		}),
		item: slot<{ value: string }>({
			props: { value: 'string' },
			attrs: (state, part) => ({
				role: 'listitem',
				'data-moving': part.api.reorder.moving(state, part.key) ? '' : undefined,
				'data-dragging': part.api.reorder.dragging(state, part.key) ? '' : undefined
			}),
			bind: (el, part) => part.api.reorder.bind(el, part)
		}),
		handle: slot<{ value: string }>({
			props: { value: 'string' },
			attrs: (state, part) => {
				const locked = state.locked.includes(part.key);
				return {
					type: 'button',
					'aria-label': `Move ${part.api.name(part.key)}`,
					'aria-pressed': state.moving?.key === part.key ? 'true' : 'false',
					disabled: locked ? '' : undefined,
					'data-locked': locked ? '' : undefined
				};
			},
			on: {
				keydown: (event, { api, key }) => { api.reorder.keydown(event, key); },
				pointerdown: (event, { api, key }) => api.reorder.pointerdown(event, key)
			}
		})
	})
});
