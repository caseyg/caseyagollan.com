<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import { select } from 'd3-selection';
	import { zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
	import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type Simulation } from 'd3-force';
	import 'd3-transition';
	import ContextMenu, { type ContextMenuItem, type ContextMenuPoint } from '../ui/ContextMenu.svelte';
	import Popover from '../ui/Popover.svelte';
	import TextField from '../ui/TextField.svelte';
	import Button from '../ui/Button.svelte';
	import Notice from '../ui/Notice.svelte';
	import FloatingBar from '../ui/FloatingBar.svelte';
	import { faviconUrl } from '../ui/LinkPreviewCard.svelte';
	import { domainOf, httpUrl } from '$lib/graph-curation';
	import { CENTER, editGraph, editorGraph, parseGraph, topicName, type GraphEdit, type Node } from '$lib/graph-markdown';
	import type { InsightSource } from '$lib/insight-types';

	interface Props {
		/** The graph file, as Markdown. */
		value: string;
		/** A topic to start on, selected and in the middle. */
		focus?: string;
		/** Names a page for a new link node, such as by fetching its title. Without it a link is named by its site. */
		describe?: (url: string) => Promise<InsightSource>;
	}

	let { value = $bindable(), focus, describe }: Props = $props();

	/*
	 * The whole homepage graph, laid out by the same forces the homepage uses, for the owner to
	 * change: right-click (or hold, on a touch screen) the background, a node or a connection for
	 * what can be done there. Every change rewrites the Markdown in `value`; nothing is saved here.
	 */

	type Placed = Node & { x: number; y: number; vx?: number; vy?: number };
	type Edge = { source: Placed; target: Placed };
	type Target = { kind: 'canvas' } | { kind: 'node'; id: string } | { kind: 'edge'; source: string; target: string };

	const doc = $derived(parseGraph(value));
	const graph = $derived(editorGraph(doc));

	// Undo and redo are whole files, since every change is one.
	let past = $state<string[]>([]);
	let future = $state<string[]>([]);
	function change(...edits: GraphEdit[]) {
		const next = editGraph(value, ...edits);
		if (next === value) return false;
		past = [...past, value].slice(-200);
		future = [];
		value = next;
		return true;
	}
	export function undo() {
		const last = past.at(-1);
		if (last === undefined) return;
		past = past.slice(0, -1);
		future = [...future, value];
		value = last;
	}
	export function redo() {
		const next = future.at(-1);
		if (next === undefined) return;
		future = future.slice(0, -1);
		past = [...past, value];
		value = next;
	}

	let svg = $state<SVGSVGElement>();
	let view = $state.raw({ x: 0, y: 0, k: 1 });
	let nodes = $state.raw<Placed[]>([]);
	let edges = $state.raw<Edge[]>([]);
	/** Counts the simulation's steps: positions live on the nodes, outside the page's state. */
	let frame = $state(0);
	let selected = $state.raw<Target | null>(null);
	/** A connection being drawn from a node: it follows the pointer until a node is pressed. */
	let connecting = $state.raw<{ from: string; drag: boolean } | null>(null);
	let pointer = $state.raw({ x: 0, y: 0 });

	const placed = new Map<string, Placed>();
	/** Where a node about to be made should appear. */
	const arriving = new Map<string, { x: number; y: number }>();
	let simulation: Simulation<Placed, Edge> | undefined;
	let zoomer: ZoomBehavior<SVGSVGElement, unknown> | undefined;

	const radius = (node: Node) => (node.type === 'center' ? 9 : node.type === 'category' ? 7 : node.type === 'citation' ? 9 : 5);
	const label = (node: Node) => {
		if (node.type !== 'citation') return node.id;
		const title = node.title || domainOf(node.url ?? '') || '';
		return title.length > 30 ? `${title.slice(0, 29)}…` : title;
	};

	$effect(() => {
		const next = graph;
		untrack(() => layOut(next));
	});

	function layOut(next: typeof graph) {
		const first = !simulation;
		const ids = new Set(next.nodes.map((node) => node.id));
		for (const id of placed.keys()) if (!ids.has(id)) placed.delete(id);
		const list = next.nodes.map((node) => {
			const kept = placed.get(node.id);
			if (kept) return Object.assign(kept, node);
			const near = arriving.get(node.id) ?? (node.parent ? placed.get(node.parent) : undefined);
			const fresh: Placed = { ...node, x: (near?.x ?? 0) + (arriving.has(node.id) ? 0 : (Math.random() - 0.5) * 60), y: (near?.y ?? 0) + (arriving.has(node.id) ? 0 : (Math.random() - 0.5) * 60) };
			placed.set(node.id, fresh);
			return fresh;
		});
		arriving.clear();
		const lines = next.links.flatMap((link) => {
			const source = placed.get(link.source);
			const target = placed.get(link.target);
			return source && target ? [{ source, target }] : [];
		});
		simulation ??= forceSimulation<Placed, Edge>()
			.force('link', forceLink<Placed, Edge>().distance((edge) => (edge.target.type === 'citation' ? 45 : 70)))
			.force('charge', forceManyBody().strength(-260))
			.force('x', forceX(0).strength(0.04))
			.force('y', forceY(0).strength(0.04))
			.force('collide', forceCollide<Placed>().radius(26))
			.on('tick', () => frame++);
		simulation.nodes(list);
		(simulation.force('link') as ReturnType<typeof forceLink<Placed, Edge>>).links(lines);
		nodes = list;
		edges = lines;
		if (first) {
			simulation.stop().tick(260);
			simulation.alpha(0.05).restart();
			void tick().then(() => (focus && placed.has(focus) ? goTo(focus) : fit(false)));
		} else {
			simulation.alpha(0.4).restart();
		}
		if (selected?.kind === 'node' && !ids.has(selected.id)) selected = null;
		if (selected?.kind === 'edge' && !lines.some((edge) => edge.source.id === (selected as { source: string }).source && edge.target.id === (selected as { target: string }).target)) selected = null;
		if (connecting && !ids.has(connecting.from)) connecting = null;
	}

	onDestroy(() => simulation?.stop());

	$effect(() => {
		if (!svg) return;
		const behavior = zoom<SVGSVGElement, unknown>()
			.scaleExtent([0.15, 4])
			// Pressing a node or a connection is for it, not for moving the view.
			.filter((event: Event) => {
				const mouse = event as MouseEvent;
				if (event.type === 'dblclick' || mouse.button || (mouse.ctrlKey && event.type !== 'wheel')) return false;
				return event.type === 'wheel' || !(event.target as Element).closest('[data-node], [data-edge]');
			})
			.on('zoom', (event) => (view = { x: event.transform.x, y: event.transform.y, k: event.transform.k }));
		select(svg).call(behavior);
		zoomer = behavior;
		return () => { select(svg!).on('.zoom', null); };
	});

	/** Shows everything. */
	export function fit(smooth = true) {
		if (!svg || !zoomer || !nodes.length) return;
		const box = svg.getBoundingClientRect();
		const xs = nodes.map((node) => node.x);
		const ys = nodes.map((node) => node.y);
		const [left, right, top, bottom] = [Math.min(...xs) - 80, Math.max(...xs) + 80, Math.min(...ys) - 50, Math.max(...ys) + 50];
		const k = Math.max(0.15, Math.min(1.5, box.width / (right - left), box.height / (bottom - top)));
		move(zoomIdentity.translate(box.width / 2 - ((left + right) / 2) * k, box.height / 2 - ((top + bottom) / 2) * k).scale(k), smooth);
	}

	function goTo(id: string) {
		const node = placed.get(id);
		if (!svg || !node) return;
		const box = svg.getBoundingClientRect();
		selected = { kind: 'node', id };
		move(zoomIdentity.translate(box.width / 2 - node.x * 1.2, box.height / 2 - node.y * 1.2).scale(1.2), false);
	}

	function move(to: typeof zoomIdentity, smooth: boolean) {
		if (!svg || !zoomer) return;
		const calm = !smooth || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (calm) select(svg).call(zoomer.transform, to);
		else select(svg).transition().duration(300).call(zoomer.transform, to);
	}

	/** A place in the window as a place in the graph. */
	function inGraph(point: { clientX: number; clientY: number }) {
		const box = svg!.getBoundingClientRect();
		return { x: (point.clientX - box.left - view.x) / view.k, y: (point.clientY - box.top - view.y) / view.k };
	}

	// --- The menu

	let menu: ContextMenu;
	let target = $state.raw<Target>({ kind: 'canvas' });
	let menuAt = $state.raw<ContextMenuPoint | null>(null);
	/** Where in the graph the menu was opened, for a node made from the background. */
	let menuPlace = { x: 0, y: 0 };

	const targetId = $derived(target.kind === 'node' ? target.id : undefined);
	const targetNode = $derived(targetId === undefined ? undefined : graph.nodes.find((node) => node.id === targetId));
	const items = $derived.by<ContextMenuItem[]>(() => {
		if (target.kind === 'canvas') return [{ value: 'add-topic', label: 'Add text', icon: 'text' }];
		if (target.kind === 'edge') return [{ value: 'disconnect', label: 'Remove connection', icon: 'trash', destructive: true }];
		if (!targetNode) return [];
		if (targetNode.type === 'citation') {
			return [
				{ value: 'open', label: 'Open link', icon: 'globe' },
				{ value: 'connect', label: 'Connect', icon: 'line' },
				{ value: 'remove', label: 'Remove', icon: 'trash', destructive: true }
			];
		}
		return [
			{ value: 'add-topic', label: 'Add text', icon: 'text' },
			{ value: 'add-link', label: 'Add link', icon: 'link' },
			{ value: 'connect', label: 'Connect', icon: 'line' },
			...(targetNode.id === CENTER ? [] : ([{ value: 'rename', label: 'Rename', icon: 'pencil', group: 'node' }, { value: 'remove', label: 'Remove', icon: 'trash', destructive: true }] satisfies ContextMenuItem[]))
		];
	});
	const title = $derived(target.kind === 'node' && targetNode ? label(targetNode) : target.kind === 'edge' ? `${nameOf(target.source)} – ${nameOf(target.target)}` : undefined);

	function nameOf(id: string) {
		const node = placed.get(id);
		return node ? label(node) : id;
	}

	function targetOf(element: Element | null): Target {
		const node = element?.closest<SVGElement>('[data-node]');
		if (node) return { kind: 'node', id: node.dataset.node! };
		const edge = element?.closest<SVGElement>('[data-edge]');
		if (edge) return { kind: 'edge', source: edge.dataset.source!, target: edge.dataset.target! };
		return { kind: 'canvas' };
	}

	let heldAt = 0;
	function openMenu(next: Target, at: { clientX: number; clientY: number }) {
		target = next;
		selected = next.kind === 'canvas' ? null : next;
		connecting = null;
		form = null;
		menuAt = { x: at.clientX, y: at.clientY };
		menuPlace = inGraph(at);
		void tick().then(() => menu.openAt(menuAt!));
	}

	function oncontextmenu(event: MouseEvent) {
		event.preventDefault();
		// A held finger already opened it where the browser also sends this.
		if (Date.now() - heldAt < 1000) return;
		openMenu(targetOf(event.target as Element), event);
	}

	// A finger held still opens the menu: iOS sends no contextmenu event for it.
	const HOLD = 500;
	const SLOP = 8;
	let hold: { id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
	function startHold(event: PointerEvent) {
		endHold();
		if (event.pointerType === 'mouse' || !event.isPrimary) return;
		const at = { clientX: event.clientX, clientY: event.clientY };
		const pressed = targetOf(event.target as Element);
		hold = {
			id: event.pointerId, x: event.clientX, y: event.clientY,
			timer: setTimeout(() => {
				hold = null;
				heldAt = Date.now();
				if (press) { press.held = true; release(press); }
				swallowClick();
				openMenu(pressed, at);
			}, HOLD)
		};
	}
	function moveHold(event: PointerEvent) {
		if (hold && (event.pointerId !== hold.id || Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > SLOP)) endHold();
	}
	function endHold() {
		if (hold) clearTimeout(hold.timer);
		hold = null;
	}
	/** The click a lifted finger sends after a hold would count as a press outside the menu and close it. */
	function swallowClick() {
		const stop = (event: Event) => { event.stopPropagation(); event.preventDefault(); done(); };
		const done = () => { window.removeEventListener('click', stop, true); window.removeEventListener('pointerdown', done, true); };
		window.addEventListener('click', stop, true);
		window.addEventListener('pointerdown', done, true);
	}

	function onAction(action: string) {
		const current = target;
		if (action === 'add-topic') return openForm('topic');
		if (action === 'add-link') return openForm('link');
		if (action === 'rename') return openForm('rename');
		if (action === 'disconnect' && current.kind === 'edge') return removeEdge(current.source, current.target);
		if (current.kind !== 'node') return;
		if (action === 'remove') return removeNode(current.id);
		if (action === 'open' && targetNode?.url && httpUrl(targetNode.url)) return void window.open(targetNode.url, '_blank', 'noopener');
		if (action === 'connect') {
			const from = placed.get(current.id);
			if (from) pointer = { x: from.x, y: from.y };
			connecting = { from: current.id, drag: false };
		}
	}

	function removeNode(id: string) {
		const node = placed.get(id);
		if (!node || id === CENTER) return;
		if (node.type === 'citation') change({ edit: 'remove-source', topic: node.parent!, url: node.url! });
		else change({ edit: 'remove-topic', id });
	}

	function removeEdge(source: string, to: string) {
		const end = placed.get(to);
		if (end?.type === 'citation') change({ edit: 'remove-source', topic: source, url: end.url! });
		else change({ edit: 'disconnect', source, target: to });
	}

	/** Whether the connection being drawn can end on this node: a link joins topics, never another link. */
	function canJoin(node: Node): boolean {
		if (!connecting || node.id === connecting.from) return false;
		const from = placed.get(connecting.from);
		return !!from && !(from.type === 'citation' && node.type === 'citation');
	}

	function join(id: string | undefined) {
		const from = connecting && placed.get(connecting.from);
		const to = id ? placed.get(id) : undefined;
		connecting = null;
		if (!from || !to || from === to) return;
		const page = from.type === 'citation' ? from : to.type === 'citation' ? to : undefined;
		const topic = page === from ? to : from;
		if (page && topic.type === 'citation') return;
		if (page) change({ edit: 'add-source', topic: topic.id, source: { url: page.url!, title: page.title ?? '', page_age: null, cited_text: page.cited_text ?? null } });
		else change({ edit: 'connect', source: from.id, target: to.id });
	}

	// --- Naming a new node

	let form = $state<'topic' | 'rename' | 'link' | null>(null);
	let formOpen = $state(false);
	let formValue = $state('');
	let formError = $state('');
	let busy = $state(false);
	$effect(() => { if (!formOpen) form = null; });

	async function openForm(kind: 'topic' | 'rename' | 'link') {
		formValue = kind === 'rename' && target.kind === 'node' ? target.id : '';
		formError = '';
		form = kind;
		await tick();
		formOpen = true;
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy || !form) return;
		const from = target.kind === 'node' ? target.id : undefined;
		if (form === 'link') {
			const raw = formValue.trim();
			const url = httpUrl(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
			if (!url || !from) { formError = 'Enter a web address, like example.com/page.'; return; }
			busy = true;
			const fallback: InsightSource = { url, title: domainOf(url) ?? url, page_age: null, cited_text: null };
			const source = describe ? await describe(url).catch(() => fallback) : fallback;
			busy = false;
			change({ edit: 'add-source', topic: from, source });
			formOpen = false;
			return;
		}
		const name = topicName(formValue);
		if (!name) { formError = 'That name can’t be used.'; return; }
		if (form === 'rename' && from) {
			if (name !== from && (name === CENTER || doc.topics.includes(name))) { formError = 'Another topic has that name.'; return; }
			const old = placed.get(from);
			if (old) arriving.set(name, { x: old.x, y: old.y });
			if (change({ edit: 'rename-topic', id: from, name })) selected = { kind: 'node', id: name };
		} else {
			if (!placed.has(name) && !from) arriving.set(name, menuPlace);
			change({ edit: 'add-topic', name, parent: from });
			selected = { kind: 'node', id: name };
		}
		formOpen = false;
	}

	// --- Pressing and dragging nodes

	let press: { id: string; pointer: number; x: number; y: number; moved: boolean; held: boolean; element: Element } | null = null;

	function release(pressed: NonNullable<typeof press>) {
		const node = placed.get(pressed.id);
		if (node) node.fx = node.fy = null;
		simulation?.alphaTarget(0);
		if (connecting?.drag) connecting = null;
	}

	function nodeDown(event: PointerEvent, node: Placed) {
		if (event.button !== 0) return;
		const element = event.currentTarget as Element;
		element.setPointerCapture(event.pointerId);
		press = { id: node.id, pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false, held: false, element };
		// Shift and drag draws a connection instead of moving the node.
		if (event.shiftKey && !connecting) {
			pointer = { x: node.x, y: node.y };
			connecting = { from: node.id, drag: true };
		}
	}

	function nodeMove(event: PointerEvent, node: Placed) {
		if (!press || press.pointer !== event.pointerId || press.held) return;
		if (!press.moved) {
			if (Math.hypot(event.clientX - press.x, event.clientY - press.y) <= (event.pointerType === 'mouse' ? 3 : SLOP)) return;
			press.moved = true;
			if (!connecting?.drag) simulation?.alphaTarget(0.3).restart();
		}
		const at = inGraph(event);
		if (connecting?.drag) pointer = at;
		else { node.fx = at.x; node.fy = at.y; }
	}

	function nodeUp(event: PointerEvent, node: Placed) {
		const pressed = press;
		if (!pressed || pressed.pointer !== event.pointerId) return;
		press = null;
		if (pressed.held) return;
		if (connecting?.drag) {
			const over = pressed.moved ? targetOf(document.elementFromPoint(event.clientX, event.clientY)) : null;
			return join(over?.kind === 'node' ? over.id : undefined);
		}
		release(pressed);
		if (pressed.moved) return;
		if (connecting) join(canJoin(node) ? node.id : undefined);
		else selected = { kind: 'node', id: node.id };
	}

	function nodeCancel(event: PointerEvent) {
		if (!press || press.pointer !== event.pointerId) return;
		release(press);
		press = null;
	}

	function onpointermove(event: PointerEvent) {
		moveHold(event);
		if (connecting && !connecting.drag && event.pointerType === 'mouse') pointer = inGraph(event);
	}

	function onclick(event: MouseEvent) {
		const pressed = targetOf(event.target as Element);
		if (pressed.kind === 'node') return;
		if (connecting) { connecting = null; return; }
		selected = pressed.kind === 'edge' ? pressed : null;
	}

	function onkeydown(event: KeyboardEvent) {
		const field = (event.target as Element | null)?.closest?.('input, textarea, [contenteditable]');
		if (field || formOpen) return;
		const key = event.key.toLowerCase();
		if ((event.metaKey || event.ctrlKey) && key === 'z') {
			event.preventDefault();
			if (event.shiftKey) redo(); else undo();
		} else if ((event.metaKey || event.ctrlKey) && key === 'y') {
			event.preventDefault();
			redo();
		} else if (event.key === 'Escape' && connecting) {
			connecting = null;
		} else if ((event.key === 'Delete' || event.key === 'Backspace') && selected && selected.kind !== 'canvas') {
			event.preventDefault();
			if (selected.kind === 'node') removeNode(selected.id); else removeEdge(selected.source, selected.target);
		}
	}

	const at = (node: Placed, _frame: number) => `translate(${node.x},${node.y})`;
	const x = (node: Placed, _frame: number) => node.x;
	const y = (node: Placed, _frame: number) => node.y;
	const from = $derived(connecting ? placed.get(connecting.from) : undefined);
	const isSelectedEdge = (edge: Edge) => selected?.kind === 'edge' && selected.source === edge.source.id && selected.target === edge.target.id;
</script>

<svelte:window {onkeydown} />

<div class="graph-editor" class:connecting={!!connecting}>
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
	<svg
		bind:this={svg}
		role="application"
		aria-label="Homepage graph"
		{oncontextmenu}
		{onclick}
		{onpointermove}
		onpointerdown={startHold}
		onpointerup={endHold}
		onpointercancel={endHold}
	>
		<g transform="translate({view.x},{view.y}) scale({view.k})">
			{#each edges as edge (`${edge.source.id}\n${edge.target.id}`)}
				<g class="edge" class:selected={isSelectedEdge(edge)} data-edge data-source={edge.source.id} data-target={edge.target.id}>
					<line x1={x(edge.source, frame)} y1={y(edge.source, frame)} x2={x(edge.target, frame)} y2={y(edge.target, frame)} />
					<line class="hit" x1={x(edge.source, frame)} y1={y(edge.source, frame)} x2={x(edge.target, frame)} y2={y(edge.target, frame)} />
				</g>
			{/each}
			{#if connecting && from}
				<line class="drawing" x1={x(from, frame)} y1={y(from, frame)} x2={pointer.x} y2={pointer.y} />
			{/if}
			{#each nodes as node (node.id)}
				<g
					class="node {node.type}"
					class:selected={selected?.kind === 'node' && selected.id === node.id}
					class:from={connecting?.from === node.id}
					class:unjoinable={!!connecting && !canJoin(node) && connecting.from !== node.id}
					data-node={node.id}
					transform={at(node, frame)}
					onpointerdown={(event) => nodeDown(event, node)}
					onpointermove={(event) => nodeMove(event, node)}
					onpointerup={(event) => nodeUp(event, node)}
					onpointercancel={nodeCancel}
				>
					<circle class="ring" r={radius(node) + 5} />
					<circle class="dot" r={radius(node)} />
					{#if node.type === 'citation' && node.url}
						<image href={faviconUrl(node.url)} x="-8" y="-8" width="16" height="16" />
					{/if}
					<text dy={-radius(node) - 7} text-anchor="middle">{label(node)}</text>
				</g>
			{/each}
		</g>
	</svg>

	<div class="graph-editor-bar">
		<FloatingBar label="History and view" size="sm">
			<Button variant="icon" icon="undo" label="Undo" disabled={!past.length} onclick={undo} />
			<Button variant="icon" icon="redo" label="Redo" disabled={!future.length} onclick={redo} />
			<span class="floating-bar-divider" aria-hidden="true"></span>
			<Button variant="icon" icon="fit" label="Fit to screen" onclick={() => fit()} />
		</FloatingBar>
	</div>
</div>

<ContextMenu bind:this={menu} {items} {title} {onAction} />

<Popover bind:open={formOpen} anchor={menuAt} label={form === 'link' ? 'Add link' : form === 'rename' ? 'Rename' : 'Add text'} hideTitle={false} panelClass="graph-editor-form">
	<form onsubmit={submit} novalidate>
		{#if form === 'link'}
			<TextField label="Link" hideLabel bind:value={formValue} inputmode="url" placeholder="https://" autocomplete="off" required />
		{:else}
			<TextField label="Name" hideLabel bind:value={formValue} autocomplete="off" maxlength="200" selectOnFocus={form === 'rename'} required />
		{/if}
		{#if formError}<Notice tone="error">{formError}</Notice>{/if}
		<div class="graph-editor-form-actions">
			<Button variant="quiet" size="sm" onclick={() => (formOpen = false)}>Cancel</Button>
			<Button variant="primary" size="sm" type="submit" disabled={busy}>{form === 'rename' ? 'Rename' : 'Add'}</Button>
		</div>
	</form>
</Popover>

<style>
	.graph-editor {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 20rem;
		border-radius: var(--radius-md);
		background: var(--surface-sunken);
		overflow: hidden;
	}

	svg {
		display: block;
		width: 100%;
		height: 100%;
		cursor: grab;
		/* The graph takes every touch: one finger moves the view, two zoom, a hold opens the menu. */
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
	}

	svg:active {
		cursor: grabbing;
	}

	.connecting svg {
		cursor: crosshair;
	}

	.edge line {
		stroke: var(--border-strong);
		stroke-width: 1.5;
	}

	.edge .hit {
		stroke: transparent;
		stroke-width: 16;
		cursor: pointer;
	}

	.edge.selected line:not(.hit) {
		stroke: var(--text-primary);
		stroke-width: 3;
	}

	.drawing {
		stroke: var(--text-primary);
		stroke-width: 2;
		stroke-dasharray: 6 5;
		pointer-events: none;
	}

	.node {
		cursor: pointer;
	}

	.node .dot {
		fill: var(--text-primary);
	}

	/* Wide enough for a finger, and drawn only around the node in hand. */
	.node .ring {
		fill: transparent;
		stroke: none;
	}

	.node.selected .ring,
	.node.from .ring {
		stroke: var(--text-primary);
		stroke-width: 2;
	}

	.node.from .ring {
		stroke-dasharray: 4 3;
	}

	.node text {
		fill: var(--text-secondary);
		font-size: var(--fs-sm);
		font-weight: var(--fw-light);
		paint-order: stroke;
		stroke: var(--bg-primary);
		stroke-width: 3px;
		stroke-linejoin: round;
	}

	.node.center text,
	.node.category text {
		fill: var(--text-primary);
		font-size: var(--fs-base);
		font-weight: var(--fw-regular);
	}

	.node.citation text {
		fill: var(--text-muted);
		font-size: var(--fs-xs);
	}

	.node.selected text {
		fill: var(--text-primary);
		font-weight: var(--fw-medium);
	}

	.node.unjoinable {
		opacity: 0.35;
	}

	.node image {
		pointer-events: none;
		clip-path: circle(8px);
	}

	.graph-editor-bar {
		position: absolute;
		bottom: var(--space-2);
		left: var(--space-2);
	}

	:global(.graph-editor-form) {
		width: min(20rem, calc(100vw - 2 * var(--space-4)));
		padding: var(--space-2) var(--space-3);
	}

	form :global(.text-field) {
		margin-top: 0;
	}

	.graph-editor-form-actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
		margin-bottom: var(--space-1);
	}
</style>
