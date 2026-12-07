<script module lang="ts">
	export interface GraphItem<V> {
		key: string;
		value: V;
		/** The one node everything hangs from, held at the top middle. */
		center?: boolean;
	}
</script>

<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import { onMount, tick } from 'svelte';
	import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force';


	interface Props {
		items: GraphItem<T>[];
		/** Connections as pairs of keys. */
		edges: [string, string][];
		item: Snippet<[T, GraphItem<T>]>;
		/** Names the graph for assistive technology. */
		label?: string;
	}

	let { items, edges, item, label }: Props = $props();

	type Placed = SimulationNodeDatum & { key: string; w: number; h: number; r: number; center: boolean };

	let board: HTMLDivElement;
	let width = $state(0);
	let height = $state(0);
	let placed = $state<Record<string, { x: number; y: number }>>({});
	let laidOut = $state(false);
	let order = $state<string[]>([]);
	let drag: { key: string; x: number; y: number; at: { x: number; y: number }; id: number } | null = null;

	const NARROW = 700;
	const GAP = 28;

	/** Lays the pieces out as a graph: each pushed off the others, pulled toward what it connects to, held inside the page's width. */
	async function layout() {
		width = board.clientWidth;
		if (width < NARROW) {
			laidOut = false;
			return;
		}
		// Measured as they will stand: each piece at its own width, out of the column.
		laidOut = true;
		await tick();
		const nodes: Placed[] = items.map((entry) => {
			const el = board.querySelector<HTMLElement>(`[data-node="${CSS.escape(entry.key)}"]`);
			const w = el?.offsetWidth ?? 200;
			const h = el?.offsetHeight ?? 100;
			return { key: entry.key, w, h, r: Math.hypot(w, h) / 2, center: !!entry.center };
		});
		const byKey = new Map(nodes.map((node) => [node.key, node]));
		const links = edges.filter(([a, b]) => byKey.has(a) && byKey.has(b)).map(([source, target]) => ({ source, target }));
		const center = nodes.find((node) => node.center);
		if (center) [center.fx, center.fy] = [width / 2, center.h / 2];
		// Start each node near what it hangs from: the center's own spread in an arc below it, the rest around their parent.
		const parentOf = new Map<string, string>();
		for (const { source, target } of links) if (!parentOf.has(target)) parentOf.set(target, source);
		const kids = (key: string) => nodes.filter((node) => parentOf.get(node.key) === key);
		const firstRing = center ? kids(center.key) : [];
		firstRing.forEach((node, i) => {
			const angle = Math.PI * (0.1 + (0.8 * (i + 0.5)) / firstRing.length);
			[node.x, node.y] = [width / 2 - Math.cos(angle) * width * 0.42, (center?.h ?? 0) + Math.sin(angle) * width * 0.5];
			kids(node.key).forEach((kid, j) => ([kid.x, kid.y] = [(node.x ?? 0) + Math.cos(j * 2.4) * 160, (node.y ?? 0) + Math.sin(j * 2.4) * 160]));
		});
		const hub = (node: Placed) => !!center && parentOf.get(node.key) !== center.key;
		const simulation = forceSimulation(nodes)
			.force('link', forceLink<Placed, { source: string; target: string }>(links).id((node) => node.key)
				.distance((link) => ((link.source as unknown as Placed).r + (link.target as unknown as Placed).r) * (hub(link.target as unknown as Placed) ? 0.42 : 0.9))
				.strength((link) => (hub(link.target as unknown as Placed) ? 1 : 0.05)))
			// Each node drawn toward what it hangs from, so a topic's posts gather round it.
			.force('cluster', (alpha) => {
				for (const node of nodes) {
					const parent = byKey.get(parentOf.get(node.key) ?? '');
					if (!parent || parent === center) continue;
					node.vx = (node.vx ?? 0) + ((parent.x ?? 0) - (node.x ?? 0)) * 0.08 * alpha;
					node.vy = (node.vy ?? 0) + ((parent.y ?? 0) - (node.y ?? 0)) * 0.08 * alpha;
				}
			})
			.force('charge', forceManyBody<Placed>().strength(-120))
			.force('collide', forceCollide<Placed>((node) => Math.max(node.w, node.h) * 0.56 + GAP / 2).iterations(3))
			.force('x', forceX<Placed>(width / 2).strength(0.03))
			.force('y', forceY<Placed>(0).strength(0.012))
			.stop();
		for (let i = 0; i < 400; i++) {
			simulation.tick();
			// Inside the page's width, and below the top.
			for (const node of nodes) {
				node.x = Math.min(Math.max(node.x ?? 0, node.w / 2), width - node.w / 2);
				node.y = Math.max(node.y ?? 0, node.h / 2);
			}
		}
		placed = Object.fromEntries(nodes.map((node) => [node.key, { x: node.x ?? 0, y: node.y ?? 0 }]));
		height = Math.max(...nodes.map((node) => (node.y ?? 0) + node.h / 2)) + GAP;
		laidOut = true;
	}

	onMount(() => {
		let frame = requestAnimationFrame(() => void layout());
		let lastWidth = board.clientWidth;
		const observer = new ResizeObserver(() => {
			if (Math.abs(board.clientWidth - lastWidth) < 40) return;
			lastWidth = board.clientWidth;
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => void layout());
		});
		observer.observe(board);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
		};
	});

	const INTERACTIVE = 'a, button, input, textarea, select, label, summary, [contenteditable], svg, canvas';

	function down(event: PointerEvent, key: string) {
		if (!laidOut || event.button !== 0 || (event.target as Element).closest(INTERACTIVE)) return;
		drag = { key, x: event.clientX, y: event.clientY, at: { ...placed[key] }, id: event.pointerId };
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		order = [...order.filter((k) => k !== key), key];
	}

	function move(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.id) return;
		placed[drag.key] = { x: drag.at.x + event.clientX - drag.x, y: drag.at.y + event.clientY - drag.y };
	}

	function up(event: PointerEvent) {
		if (drag?.id === event.pointerId) drag = null;
	}
</script>

<!--
	Pieces of a page drawn as a graph: each a node, joined by lines to what it belongs to, laid out
	by force and picked up to move (by anything in it that isn't a link or control). Before script, and
	on narrow screens, the pieces stand in one column in the order given.
-->
<div class="content-graph" class:laid-out={laidOut} bind:this={board} style:height={laidOut ? `${height}px` : undefined} role="group" aria-label={label}>
	{#if laidOut}
		<svg class="edges" width={width} height={height} aria-hidden="true">
			{#each edges as [a, b] (`${a}>${b}`)}
				{#if placed[a] && placed[b]}<line x1={placed[a].x} y1={placed[a].y} x2={placed[b].x} y2={placed[b].y} />{/if}
			{/each}
		</svg>
	{/if}
	{#each items as entry (entry.key)}
		{@const at = placed[entry.key]}
		<div
			class="node"
			class:center={entry.center}
			data-node={entry.key}
			style:left={laidOut && at ? `${at.x}px` : undefined}
			style:top={laidOut && at ? `${at.y}px` : undefined}
			style:z-index={order.indexOf(entry.key) + 2}
			onpointerdown={(event) => down(event, entry.key)}
			onpointermove={move}
			onpointerup={up}
			onpointercancel={up}
		>
			{@render item(entry.value, entry)}
		</div>
	{/each}
</div>

<style>
	.content-graph {
		position: relative;
		display: grid;
		gap: var(--space-4);
	}

	.laid-out {
		display: block;
	}

	.edges {
		position: absolute;
		inset: 0;
		overflow: visible;
		pointer-events: none;
	}

	.edges line {
		stroke: var(--border-strong);
		stroke-width: 1.5;
	}

	.laid-out .node {
		position: absolute;
		translate: -50% -50%;
		cursor: grab;
		touch-action: pan-y;
	}

	.laid-out .node:active {
		cursor: grabbing;
	}
</style>
