<script lang="ts">
	import { onDestroy } from 'svelte';
	import { bindDrag, dragThreshold } from '@ui-sdk/core';
	import { stepOrder, type HillAction, type HillDot, type HillItem } from '$lib/draft-hill';
	import Button from '../ui/Button.svelte';
	import ContextMenu, { type ContextMenuItem } from '../ui/ContextMenu.svelte';
	import Disclosure from '../ui/Disclosure.svelte';
	import HillChart, { type HillChartDot } from '../ui/HillChart.svelte';
	import HillSpark from '../ui/HillSpark.svelte';
	import Switch from '../ui/Switch.svelte';

	interface Props {
		/** The owner's drafts, in the owner's order, hidden ones included. Leave out for visitors. */
		items?: HillItem[];
		/** What a visitor is given: places and titles. */
		dots?: HillDot[];
		/** Shows the owner's controls: dragging, links, the menu and the list. */
		owner?: boolean;
		/** The draft open in the editor around this chart: marked, and given a "Show on hill chart" switch. */
		currentKey?: string;
		/** Less height, for a panel in the composer. */
		compact?: boolean;
		/** Under a "Drafts" heading that folds the chart away, leaving a sparkline of it beside the heading. */
		collapsible?: boolean;
		/** With `collapsible`: whether the chart is showing. Supports bind:open. */
		open?: boolean;
		/** The list of drafts under the chart starts open. */
		listOpen?: boolean;
		/** A line under the chart, such as why a change was not saved. */
		notice?: string;
		/** Folded, with the open chart's room kept under it where the root says this browser left it open. */
		reserve?: boolean;
		/** The drafts are on their way: the signed-in owner's list line keeps its room. */
		pending?: boolean;
		onaction?: (action: HillAction) => void;
	}

	let { items = [], dots = [], owner = false, currentKey, compact = false, collapsible = false, open = $bindable(false), listOpen = $bindable(false), notice = '', reserve = false, pending = false, onaction }: Props = $props();

	const visible = $derived(items.filter((item) => !item.hidden));
	const hiddenCount = $derived(items.length - visible.length);
	const chartDots = $derived<HillChartDot[]>(owner
		? visible.map((item) => ({ key: item.key, label: item.title, x: item.x, href: item.href, current: item.key === currentKey }))
		: dots.map((dot, index) => ({ key: `v:${index}`, label: dot.title, x: dot.x })));
	const count = $derived(`${visible.length} ${visible.length === 1 ? 'draft' : 'drafts'}${hiddenCount ? `, ${hiddenCount} hidden` : ''}`);

	const current = $derived(items.find((item) => item.key === currentKey));

	let menu: ContextMenu | undefined = $state();
	let menuKey = $state('');
	const menuItem = $derived(items.find((item) => item.key === menuKey));
	const menuItems = $derived.by((): ContextMenuItem[] => {
		if (!menuItem) return [];
		const at = items.indexOf(menuItem);
		return [
			{ value: 'open', label: 'Open draft', icon: 'pencil' },
			{ value: 'up', label: 'Move up', icon: 'chevron-up', disabled: at === 0, keepOpen: true, group: 'order' },
			{ value: 'down', label: 'Move down', icon: 'chevron', disabled: at === items.length - 1, keepOpen: true, group: 'order' },
			menuItem.hidden
				? { value: 'show', label: 'Show on the hill chart', icon: 'eye', group: 'hide' }
				: { value: 'hide', label: 'Hide from the hill chart', icon: 'eye-off', group: 'hide' }
		];
	});

	function openMenu(key: string, point: { x: number; y: number }) {
		menuKey = key;
		void menu?.openAt(point);
	}

	function choose(value: string) {
		const item = menuItem;
		if (!item) return;
		if (value === 'open') location.assign(item.href);
		else if (value === 'hide' || value === 'show') onaction?.({ action: value, key: item.key });
		else if (value === 'up' || value === 'down') onaction?.({ action: 'order', keys: stepOrder(items.map((one) => one.key), item.key, value === 'up' ? -1 : 1) });
	}

	// Dragging a row by its handle: the list shows the order as it would be, and letting go keeps it.
	let list: HTMLElement | undefined = $state();
	let moving = $state<{ key: string; keys: string[] } | null>(null);
	let stop: (() => void) | undefined;
	onDestroy(() => stop?.());
	const rows = $derived(moving ? moving.keys.flatMap((key) => items.find((item) => item.key === key) ?? []) : items);

	function grab(event: PointerEvent, key: string) {
		if (event.button !== 0 || !list) return;
		stop?.();
		stop = bindDrag(event.currentTarget as HTMLElement, event, {
			threshold: dragThreshold,
			cancelOnEscape: true,
			onStart: () => void (moving = { key, keys: items.map((item) => item.key) }),
			onMove: ({ y }) => {
				if (!moving || !list) return;
				const boxes = [...list.children].map((row) => row.getBoundingClientRect());
				const over = boxes.findIndex((box) => y < box.bottom);
				const to = over < 0 ? boxes.length - 1 : over;
				const keys = moving.keys.filter((one) => one !== key);
				keys.splice(to, 0, key);
				if (keys.join() !== moving.keys.join()) moving = { key, keys };
			},
			onEnd: (_event, canceled) => {
				const done = moving;
				moving = null;
				if (done && !canceled && done.keys.join() !== items.map((item) => item.key).join()) onaction?.({ action: 'order', keys: done.keys });
			}
		});
	}

	function nudge(event: KeyboardEvent, key: string) {
		const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
		if (!by) return;
		event.preventDefault();
		onaction?.({ action: 'order', keys: stepOrder(items.map((item) => item.key), key, by) });
	}
</script>

<!--
	Drafts on a hill chart. Visitors get dots, with a title on hover. The owner drags a dot to say
	how far along a draft is, presses it to open the draft, and right-clicks it to hide or reorder;
	the list underneath does the same without a mouse.
-->
{#snippet listRoom()}<div class="owner-room" aria-hidden="true"><Disclosure>{#snippet summary()}0 drafts{/snippet}{#snippet children()}{/snippet}</Disclosure></div>{/snippet}

{#snippet body()}
	<HillChart
		dots={chartDots}
		label={owner ? 'Drafts on the hill chart' : 'Drafts in progress, by how far along they are'}
		editable={owner}
		{compact}
		onmove={(key, x) => onaction?.({ action: 'move', key, x })}
		onmenu={owner ? openMenu : undefined}
	/>
	{#if owner}
		{#if notice}<p class="notice" role="status">{notice}</p>{/if}
		{#if current}
			<Switch bind:checked={() => !current.hidden, (shown) => onaction?.({ action: shown ? 'show' : 'hide', key: current.key })}>Show on hill chart</Switch>
		{/if}
		{#if items.length}
			<Disclosure bind:open={listOpen} class="draft-hill-list">
				{#snippet summary()}{count}{/snippet}
				<ol class="rows" bind:this={list}>
					{#each rows as item (item.key)}
						<li class:hidden={item.hidden} class:moving={moving?.key === item.key} class:current={item.key === currentKey} oncontextmenu={(event) => { event.preventDefault(); openMenu(item.key, { x: event.clientX, y: event.clientY }); }}>
							<Button variant="icon" size="sm" icon="grip" class="draft-hill-grip" data-no-pull label="Reorder {item.title}: drag, or press Up or Down" onpointerdown={(event: PointerEvent) => grab(event, item.key)} onkeydown={(event: KeyboardEvent) => nudge(event, item.key)} />
							<a href={item.href}>{item.title}</a>
							<Button variant="icon" size="sm" icon={item.hidden ? 'eye-off' : 'eye'} label={item.hidden ? `Show ${item.title} on the hill chart` : `Hide ${item.title} from the hill chart`} onclick={() => onaction?.({ action: item.hidden ? 'show' : 'hide', key: item.key })} />
						</li>
					{/each}
				</ol>
			</Disclosure>
		{/if}
		<ContextMenu bind:this={menu} title={menuItem?.title} items={menuItems} onAction={choose} />
	{:else if pending}
		{@render listRoom()}
	{/if}
{/snippet}

<section class="draft-hill" class:compact aria-label="Drafts in progress">
	{#if collapsible}
		<Disclosure bind:open variant="button" class="draft-hill-fold">
			{#snippet summary(isOpen)}
				<span class="heading">Drafts</span>
				{#if !isOpen}<HillSpark xs={chartDots.map((dot) => dot.x)} />{/if}
				<span class="visually-hidden">, {chartDots.length} on the hill chart</span>
			{/snippet}
			<div class="body card">{@render body()}</div>
		</Disclosure>
		{#if reserve}<div class="body card hill-room" aria-hidden="true"><HillChart dots={[]} label="" {compact} />{@render listRoom()}</div>{/if}
	{:else}
		{@render body()}
	{/if}
</section>

<style>
	.draft-hill, .body {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		min-width: 0;
	}
	:global(:root:not([data-hill-open])) .hill-room { display: none; }
	.draft-hill { margin-bottom: var(--space-6); }
	.draft-hill :global(.switch) { align-self: flex-start; color: var(--text-secondary); font-size: var(--fs-sm); }
	.heading { font-weight: var(--fw-medium); }
	/* Unfolded from its button, the chart is a card, outlined like a post's. */
	.card {
		box-sizing: border-box;
		padding: var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
	}
	/* The room held before the chart is drawn sits where the open panel will. */
	.card.hill-room { margin-top: calc(var(--space-3) - var(--space-2)); }
	:global(.draft-hill-fold .disclosure-label) { display: inline-flex; align-items: center; gap: var(--space-2); }
	.compact { margin-bottom: 0; }

	.notice {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	.rows {
		display: flex;
		flex-direction: column;
		margin: var(--space-1) 0 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-width: 0;
		border-radius: var(--radius-sm);
	}
	li.moving { background: var(--surface-2); }
	li.current a { color: var(--text-primary); font-weight: var(--fw-medium); }
	a {
		flex: 1;
		min-width: 0;
		padding: var(--space-1) 0;
		overflow: hidden;
		color: var(--text-secondary);
		text-decoration: none;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	a:hover { text-decoration: underline; text-underline-offset: var(--underline-offset); }
	li.hidden a { color: var(--text-muted); text-decoration: line-through; }
	:global(.draft-hill-grip) { cursor: grab; touch-action: none; }
	li.moving :global(.draft-hill-grip) { cursor: grabbing; }
</style>
