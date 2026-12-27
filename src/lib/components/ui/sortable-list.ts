import { announce, bindDrag, bindDragPreview, createAutoScroll, createChange, createReorder, definePrimitive, dragThreshold, type ChangeDetails, type ReorderDraft } from '@ui-sdk/core';

/** Why the order changed: a drag, the keyboard, or a call from code. */
export type SortableListChange = ChangeDetails<'drag' | 'move-key' | 'imperative'>;

export interface SortableListOptions {
	/** Every item's key, in the order shown. */
	order?: string[];
	defaultOrder?: string[];
	onOrderChange?: (order: string[], details: SortableListChange) => void;
	/** Keys of items that stay where they are; the others still move past them. */
	locked?: string[];
	/** How many items at the top keep their order: they can only be dropped onto another, and none is moved in among them. */
	fixedTop?: number;
	/** The name screen readers hear for an item. */
	label?: (key: string) => string | undefined;
	/** An item was dropped onto another rather than between two: the order stays as it was. Leave out for a list that is only sorted. */
	onCombine?: (key: string, onto: string) => void;
	/** Whether an item can be dropped onto another. Every pair can when left out. */
	canCombine?: (key: string, onto: string) => boolean;
}

/** How much of an item's height, at its top and at its bottom, still means above or below it; the middle means onto it. */
const EDGE = 0.25;

/**
 * Where a pointer at `y` is among items lying top to bottom: `onto` one, over the middle of an
 * item that takes the one dragged, else the `index` it would have among them.
 */
export function dropPlace(items: readonly { key: string; top: number; bottom: number }[], y: number, takes: (key: string) => boolean): { onto: string } | { index: number } {
	const over = items.find((item) => y >= item.top && y < item.bottom);
	if (over && takes(over.key)) {
		const edge = (over.bottom - over.top) * EDGE;
		if (y >= over.top + edge && y < over.bottom - edge) return { onto: over.key };
	}
	return { index: items.filter((item) => (item.top + item.bottom) / 2 < y).length };
}

/**
 * A list whose items are dragged into another order by a handle, or moved with the keyboard from
 * it: Space or Enter on the handle picks the item up, the arrows (Home, End) move it, Space or Enter
 * drops it and Escape puts it back. The handle is the item's only control for moving, so an item
 * can hold links and buttons of its own; a finger on the rest of the item scrolls the page.
 *
 * With `onCombine`, an item can also be dropped onto another: over the middle of an item the others
 * stop making room and that one is marked, over its edges they sort as ever. With the keyboard,
 * Right puts the item picked up onto the one above it, Left takes it off again.
 */
export const sortableList = definePrimitive({
	name: 'sortable-list',
	options: {
		order: 'list',
		defaultOrder: 'list',
		onOrderChange: 'callback',
		locked: 'list',
		fixedTop: 'number',
		label: 'callback',
		onCombine: 'callback',
		canCombine: 'callback'
	},
	controlled: ['order'],
	state: (options: SortableListOptions) => ({
		order: options.order ?? options.defaultOrder ?? [],
		locked: options.locked ?? [],
		moving: null as ReorderDraft | null,
		/** The item the one being moved would be dropped onto. */
		onto: null as string | null
	}),
	sync: (options) => ({ ...(options.order === undefined ? {} : { order: options.order }), locked: options.locked ?? [] }),
	api: (context) => {
		const change = createChange(context);
		/** Whether an item is among those at the top that keep their order. */
		const fixed = (key: string) => {
			const at = context.store.get().order.indexOf(key);
			return at >= 0 && at < (context.options().fixedTop ?? 0);
		};
		/** Whether an item's handle does nothing. */
		const held = (key: string) => context.store.get().locked.includes(key) || (fixed(key) && !context.options().onCombine);
		const reorder = createReorder(context, {
			slot: 'item',
			key: 'order',
			draft: 'moving',
			set: (value, details) => change('order', value, details),
			disabled: (item) => held(item.key),
			label: (key) => context.options().label?.(key),
			preview: true
		});
		/** The name an item is moved by, for its handle and what screen readers hear. */
		const name = (key: string) => context.options().label?.(key) ?? key;

		const store = context.store;
		const elements = new Map<string, HTMLElement>();
		const takes = (key: string, onto: string) => key !== onto && !!context.options().onCombine && (context.options().canCombine?.(key, onto) ?? true);
		/** Marks the item the one moving would be dropped onto, or none. */
		function aim(onto: string | null) {
			if (store.get().onto === onto) return;
			store.set({ onto });
			if (onto !== null) announce(`Onto ${name(onto)}.`, { priority: 'assertive' });
		}
		/** Drops the item moving onto the one aimed at, everything else staying where it was. */
		function combine() {
			const { moving, onto } = store.get();
			store.set({ onto: null });
			reorder.cancel();
			if (moving && onto !== null) context.options().onCombine?.(moving.key, onto);
		}

		let end: (() => void) | undefined;
		context.onDestroy(() => end?.());
		/** The drag of a list whose items combine or whose top is fixed: `createReorder`'s own only ever sorts anywhere, so this aims it. */
		function pointerdown(event: PointerEvent, key: string) {
			if (!context.options().onCombine && !context.options().fixedTop) return reorder.pointerdown(event, key);
			const el = elements.get(key);
			if (!el || store.get().moving || !event.isPrimary || event.button !== 0) return;
			end?.();
			let y = event.clientY;
			const place = () => {
				const others = reorder.order(store.get()).filter((one) => one !== key);
				const rows = others.flatMap((one) => {
					const box = elements.get(one)?.getBoundingClientRect();
					return box ? [{ key: one, top: box.top, bottom: box.bottom }] : [];
				});
				const found = dropPlace(rows, y, (onto) => takes(key, onto));
				if ('onto' in found) aim(found.onto);
				else {
					aim(null);
					if (!fixed(key)) reorder.moveTo(Math.max(found.index, context.options().fixedTop ?? 0));
				}
				preview?.el.toggleAttribute('data-onto', 'onto' in found);
			};
			let preview: ReturnType<typeof bindDragPreview> | undefined;
			const scroller = createAutoScroll({ ignore: () => elements.get(key), onScroll: place });
			const clear = () => { scroller.stop(); preview?.remove(); preview = undefined; end = undefined; };
			const stop = bindDrag(el, event, {
				threshold: dragThreshold,
				cancelOnEscape: true,
				onStart: () => {
					if (!reorder.grab(key)) return false;
					const moving = store.get().moving;
					if (moving) store.set({ moving: { ...moving, pointer: true } });
					preview = bindDragPreview(el, { x: event.clientX, y: event.clientY });
					preview.el.removeAttribute('data-moving');
				},
				onMove: (sample) => {
					sample.event.preventDefault();
					y = sample.y;
					preview?.move(sample.x, sample.y);
					scroller.update(sample.x, sample.y);
					place();
				},
				onEnd: (up, canceled) => {
					const dragged = !!preview;
					clear();
					if (!dragged) return;
					if (canceled) { store.set({ onto: null }); reorder.cancel(); }
					else if (store.get().onto !== null) combine();
					else reorder.drop(up);
				}
			});
			end = () => { stop(); clear(); };
		}
		function keydown(event: KeyboardEvent, key: string) {
			const { moving, onto } = store.get();
			if (moving && !moving.pointer && context.options().onCombine && !event.defaultPrevented) {
				if (event.key === 'ArrowRight') {
					event.preventDefault();
					const above = moving.order[moving.order.indexOf(moving.key) - 1];
					if (above !== undefined && takes(moving.key, above)) aim(above);
					return;
				}
				if (onto !== null && (event.key === ' ' || event.key === 'Enter')) { event.preventDefault(); return combine(); }
				if (event.key === 'ArrowLeft') event.preventDefault();
				aim(null);
			}
			const top = context.options().fixedTop ?? 0;
			if (moving && !moving.pointer && top) {
				const sorts = ['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key);
				const at = moving.order.indexOf(moving.key);
				if (sorts && fixed(moving.key)) return event.preventDefault();
				if (event.key === 'Home' || (event.key === 'ArrowUp' && at <= top)) {
					event.preventDefault();
					return reorder.moveTo(top);
				}
			}
			reorder.keydown(event, key);
		}
		function bind(el: HTMLElement, part: { key: string; props: { value: string } }) {
			elements.set(part.key, el);
			const leave = reorder.bind(el, part);
			return () => { if (elements.get(part.key) === el) elements.delete(part.key); leave(); };
		}
		return { reorder, name, held, bind, pointerdown, keydown };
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
				'data-dragging': part.api.reorder.dragging(state, part.key) ? '' : undefined,
				'data-onto': state.moving && state.onto === part.key ? '' : undefined
			}),
			bind: (el, part) => part.api.bind(el, part)
		}),
		handle: slot<{ value: string }>({
			props: { value: 'string' },
			attrs: (state, part) => {
				const locked = state.locked.includes(part.key) || part.api.held(part.key);
				return {
					type: 'button',
					'aria-label': `Move ${part.api.name(part.key)}`,
					'aria-pressed': state.moving?.key === part.key ? 'true' : 'false',
					disabled: locked ? '' : undefined,
					'data-locked': locked ? '' : undefined
				};
			},
			on: {
				keydown: (event, { api, key }) => { api.keydown(event, key); },
				pointerdown: (event, { api, key }) => api.pointerdown(event, key)
			}
		})
	})
});
