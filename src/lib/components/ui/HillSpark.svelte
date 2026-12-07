<script lang="ts">
	import { messPath, messPoint, MESS_H, MESS_W } from '$lib/draft-hill';

	interface Props {
		/** Where each dot stands, 0 to 100. */
		xs: number[];
	}
	let { xs }: Props = $props();

	const W = 56, H = 14;
	const path = messPath(W, H, 4);
	const at = (x: number) => {
		const point = messPoint(x);
		return { cx: (point.x / MESS_W) * W, cy: (point.y / MESS_H) * H };
	};
</script>

<!-- The messy middle the size of a word, for beside a heading: the scribble and its dots, nothing to press. Decorative; say the count in words nearby. -->
<svg class="hill-spark" viewBox="0 0 {W} {H}" width={W} height={H} aria-hidden="true">
	<path d={path} />
	{#each xs as x, index (index)}{@const point = at(x)}<circle cx={point.cx} cy={point.cy} r="2" />{/each}
</svg>

<style>
	.hill-spark { flex: none; display: block; overflow: visible; }
	path { fill: none; stroke: var(--border-strong); stroke-width: 0.75; stroke-linejoin: round; }
	circle { fill: var(--text-primary); }
</style>
