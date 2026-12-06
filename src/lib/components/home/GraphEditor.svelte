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
	import RowList from '../ui/RowList.svelte';
	import Row from '../ui/Row.svelte';
	import Icon from '../ui/Icon.svelte';
	import LinkPreviewCard, { displayUrl, faviconUrl, type LinkPreviewImage } from '../ui/LinkPreviewCard.svelte';
	import { domainOf, httpUrl } from '$lib/graph-curation';
	import { CENTER, editGraph, editorGraph, parseGraph, sourceNodeId, topicName, type GraphEdit, type Node } from '$lib/graph-markdown';
	import { wikiHref } from '$lib/wiki/links';
	import type { InsightSource } from '$lib/insight-types';

	interface Props {
		/** The graph file, as Markdown. */
		value: string;
		/** A topic to start on, selected and in the middle. */
		focus?: string;
		/** Names a page for a new link node, such as by fetching its title. Without it a link is named by its site. */
		describe?: (url: string) => Promise<InsightSource>;
		/**
		 * What the homepage would also show under a topic without the file saying so: links its
		 * search found (kept for a day), Casey's wiki pages, and the topics a search suggested.
		 * Drawn faint, each with Keep to write it into the file.
		 */
		found?: Record<string, { sources: InsightSource[]; topics: string[] }>;
		/** Links and sites set never to show. Found links among them aren't drawn; they are listed behind the bar's eye. */
		hidden?: { urls: string[]; domains: string[] };
		/** Sets a link, or its whole site, never to show. */
		onhide?: (what: 'url' | 'domain', url: string) => unknown;
		/** Lets a hidden link (by address) or site (by host) show again. */
		onshow?: (what: 'url' | 'domain', value: string) => unknown;
		/** Told the selected topic, so a page can look up what is found for it. */
		onselect?: (topic: string | null) => void;
		/** A link's screenshot, for the card shown while its node is selected. */
		screenshot?: (url: string) => string;
	}

	let { value = $bindable(), focus, describe, found, hidden, onhide, onshow, onselect, screenshot }: Props = $props();

	/*
	 * The whole homepage graph, laid out by the same forces the homepage uses, for the owner to
	 * change: right-click (or hold, on a touch screen) the background, a node or a connection for
	 * what can be done there. Every change rewrites the Markdown in `value`; nothing is saved here.
	 */

	type Placed = Node & { x: number; y: number; vx?: number; vy?: number };
	type Edge = { source: Placed; target: Placed };
	type Target = { kind: 'canvas' } | { kind: 'node'; id: string } | { kind: 'edge'; source: string; target: string };

	const doc = $derived(parseGraph(value));
	let showFound = $state(true);
	const isHidden = (url: string) => {
		const host = domainOf(url);
		return !!hidden && (hidden.urls.includes(url) || (!!host && hidden.domains.some((domain) => host === domain || host.endsWith(`.${domain}`))));
	};
	/** The file's graph, and around it what was found for its topics. `ghosts` names the nodes the file doesn't hold. */
	const drawn = $derived.by(() => {
		const base = editorGraph(doc);
		const ghosts = new Set<string>();
		if (!found || !showFound) return { ...base, ghosts };
		const ids = new Set(base.nodes.map((node) => node.id));
		const nodes = [...base.nodes];
		const links = [...base.links];
		for (const [topic, extra] of Object.entries(found)) {
			if (!ids.has(topic) || ghosts.has(topic)) continue;
			for (const source of extra.sources) {
				const id = sourceNodeId(topic, source.url);
				if (ids.has(id) || !httpUrl(source.url) || isHidden(source.url)) continue;
				ids.add(id);
				ghosts.add(id);
				nodes.push({ id, type: 'citation', parent: topic, selected: false, url: source.url, title: source.title, cited_text: source.cited_text });
				links.push({ source: topic, target: id });
			}
			for (const name of extra.topics) {
				if (ids.has(name) || !topicName(name) || topicName(name) !== name) continue;
				ids.add(name);
				ghosts.add(name);
				nodes.push({ id: name, type: 'node', parent: topic, selected: false });
				links.push({ source: topic, target: name });
			}
		}
		return { nodes, links, ghosts };
	});
	const whole = $derived(drawn);
	const ghosts = $derived(drawn.ghosts);

	// A pressed topic folds away what hangs from it, and opens again at the next press. This is
	// only how the editor shows the graph: the file, and the homepage, keep everything.
	let collapsed = $state.raw<ReadonlySet<string>>(new Set());
	/** How many nodes each collapsed topic is hiding. */
	const folded = $derived.by(() => {
		const parent = new Map(whole.nodes.map((node) => [node.id, node.parent]));
		const hidden = new Set<string>();
		const counts = new Map<string, number>();
		for (const node of whole.nodes) {
			const seen = new Set<string>([node.id]);
			let top: string | undefined;
			for (let up = parent.get(node.id); up && !seen.has(up); up = parent.get(up)) {
				seen.add(up);
				if (collapsed.has(up)) top = up;
			}
			if (!top) continue;
			hidden.add(node.id);
			counts.set(top, (counts.get(top) ?? 0) + 1);
		}
		return { hidden, counts };
	});
	const graph = $derived(
		folded.hidden.size
			? { nodes: whole.nodes.filter((node) => !folded.hidden.has(node.id)), links: whole.links.filter((link) => !folded.hidden.has(link.source) && !folded.hidden.has(link.target)) }
			: whole
	);
	const hasChildren = (id: string) => whole.nodes.some((node) => node.parent === id);
	function toggle(id: string) {
		if (!collapsed.has(id) && !hasChildren(id)) return;
		const next = new Set(collapsed);
		if (!next.delete(id)) next.add(id);
		collapsed = next;
	}
	function expand(id: string | undefined) {
		if (!id || !collapsed.has(id)) return;
		const next = new Set(collapsed);
		next.delete(id);
		collapsed = next;
	}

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
		if (ghosts.has(targetNode.id)) {
			if (targetNode.type !== 'citation') return [{ value: 'keep', label: 'Keep', icon: 'pin' }];
			const site = domainOf(targetNode.url ?? '') ?? '';
			return [
				{ value: 'keep', label: 'Keep', icon: 'pin' },
				{ value: 'open', label: 'Open link', icon: 'globe' },
				...(onhide ? ([{ value: 'hide-url', label: 'Never show this link', icon: 'eye-off', destructive: true }, { value: 'hide-domain', label: `Never show ${site}`, icon: 'eye-off', destructive: true }] satisfies ContextMenuItem[]) : [])
			];
		}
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
		// A connection to something found is that thing's: there is nothing in the file to remove.
		if (edge && ghosts.has(edge.dataset.target!)) return { kind: 'node', id: edge.dataset.target! };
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
		if (action === 'keep') return keep(current.id);
		if ((action === 'hide-url' || action === 'hide-domain') && targetNode?.url) return void onhide?.(action === 'hide-url' ? 'url' : 'domain', targetNode.url);
		if (action === 'remove') return removeNode(current.id);
		if (action === 'open' && targetNode?.url && httpUrl(targetNode.url)) return void window.open(targetNode.url, '_blank', 'noopener');
		if (action === 'connect') {
			const from = placed.get(current.id);
			if (from) pointer = { x: from.x, y: from.y };
			connecting = { from: current.id, drag: false };
		}
	}

	/** Writes something found into the file, where it stands. */
	function keep(id: string) {
		const node = placed.get(id);
		if (!node || !ghosts.has(id) || !node.parent) return;
		if (node.type === 'citation') change({ edit: 'add-source', topic: node.parent, source: { url: node.url!, title: node.title ?? '', page_age: null, cited_text: node.cited_text ?? null } });
		else change({ edit: 'add-topic', name: id, parent: node.parent });
	}

	function removeNode(id: string) {
		const node = placed.get(id);
		if (!node || id === CENTER || ghosts.has(id)) return;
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
		if (!connecting || node.id === connecting.from || ghosts.has(node.id)) return false;
		const from = placed.get(connecting.from);
		return !!from && !(from.type === 'citation' && node.type === 'citation');
	}

	function join(id: string | undefined) {
		const from = connecting && placed.get(connecting.from);
		const to = id ? placed.get(id) : undefined;
		connecting = null;
		if (!from || !to || from === to || ghosts.has(to.id) || ghosts.has(from.id)) return;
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
			expand(from);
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
			expand(from);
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
		else {
			selected = { kind: 'node', id: node.id };
			toggle(node.id);
		}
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
	$effect(() => {
		const topic = selected?.kind === 'node' && !selected.id.startsWith('citation:') ? selected.id : null;
		untrack(() => onselect?.(topic));
	});

	// The selected link's card, with its screenshot once that has loaded.
	const shownLink = $derived.by(() => {
		const id = selected?.kind === 'node' ? selected.id : undefined;
		const node = id ? whole.nodes.find((one) => one.id === id) : undefined;
		return node?.type === 'citation' && node.url ? node : undefined;
	});
	let shot = $state<LinkPreviewImage>('loading');
	$effect(() => {
		const src = shownLink?.url && screenshot ? screenshot(shownLink.url) : undefined;
		shot = 'loading';
		if (!src) return;
		const image = new Image();
		image.onload = () => (shot = { src });
		image.onerror = () => (shot = 'error');
		image.src = src;
		return () => { image.onload = image.onerror = null; };
	});
	const hiddenCount = $derived((hidden?.urls.length ?? 0) + (hidden?.domains.length ?? 0));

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
				<g class="edge" class:selected={isSelectedEdge(edge)} class:ghost={ghosts.has(edge.target.id)} data-edge data-source={edge.source.id} data-target={edge.target.id}>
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
					class:collapsed={collapsed.has(node.id)}
					class:ghost={ghosts.has(node.id)}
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
					{#if collapsed.has(node.id)}<text class="count" dy={radius(node) + 16} text-anchor="middle">+{folded.counts.get(node.id) ?? 0}</text>{/if}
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
			{#if found}
				<span class="floating-bar-divider" aria-hidden="true"></span>
				<Button variant="icon" icon="search" label="Found links and topics" pressed={showFound} onclick={() => (showFound = !showFound)} />
			{/if}
			{#if hiddenCount}
				<Popover label="Never shown" hideTitle={false} panelClass="graph-editor-hidden">
					{#snippet trigger()}<Icon name="eye-off" size={16} />{/snippet}
					<RowList flush>
						{#each hidden?.domains ?? [] as domain (domain)}
							<Row title={domain}>
								{#snippet action()}{#if onshow}<Button variant="icon" size="sm" icon="close" label="Show {domain} again" onclick={() => onshow('domain', domain)} />{/if}{/snippet}
							</Row>
						{/each}
						{#each hidden?.urls ?? [] as url (url)}
							<Row title={displayUrl(url)}>
								{#snippet action()}{#if onshow}<Button variant="icon" size="sm" icon="close" label="Show this link again" onclick={() => onshow('url', url)} />{/if}{/snippet}
							</Row>
						{/each}
					</RowList>
				</Popover>
			{/if}
		</FloatingBar>
	</div>

	{#if shownLink?.url}
		<div class="graph-editor-preview">
			<LinkPreviewCard href={shownLink.url} localHref={wikiHref(shownLink.url) ?? undefined} title={shownLink.title || undefined} excerpt={shownLink.cited_text || undefined} image={screenshot ? shot : undefined} interactive />
		</div>
	{/if}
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

	/* A folded topic is a ring with the number it holds under it. */
	.node.collapsed .dot {
		fill: var(--bg-primary);
		stroke: var(--text-primary);
		stroke-width: 2;
	}

	.node .count {
		fill: var(--text-primary);
		font-size: var(--fs-xs);
		font-weight: var(--fw-medium);
	}

	/* Found, not in the file: faint, with a broken line to it. */
	.node.ghost {
		opacity: 0.55;
	}

	.node.ghost.selected {
		opacity: 1;
	}

	.edge.ghost line:not(.hit) {
		stroke-dasharray: 3 4;
	}

	.graph-editor-preview {
		position: absolute;
		top: var(--space-2);
		right: var(--space-2);
		max-width: calc(100% - 2 * var(--space-2));
	}

	:global(.graph-editor-hidden) {
		width: min(20rem, calc(100vw - 2 * var(--space-4)));
		max-height: 60vh;
		overflow-y: auto;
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
