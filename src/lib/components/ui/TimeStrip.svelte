<script lang="ts">
	interface Props {
		/** One count per equal span of time, oldest first. */
		values: number[];
		/** Said in place of the picture, such as "Last in March 2024". Without it the strip is decoration. */
		label?: string;
	}

	let { values, label }: Props = $props();

	const most = $derived(Math.max(1, ...values));
	// The square root keeps a single post visible beside a busy month.
	const marks = $derived(values.map((value, index) => ({ index, strength: value ? 0.25 + 0.75 * Math.sqrt(value / most) : 0 })).filter(({ strength }) => strength));
</script>

<!-- When something happened, at the size of a word: a mark for each span that has any, stronger where there were more. -->
<svg class="time-strip" viewBox="0 0 {Math.max(1, values.length)} 1" preserveAspectRatio="none" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
	{#each marks as mark (mark.index)}<rect x={mark.index} y="0" width="1" height="1" opacity={mark.strength.toFixed(2)} />{/each}
</svg>

<style>
	.time-strip {
		display: block;
		width: 100%;
		min-width: 4rem;
		height: 0.875em;
		border-radius: 2px;
		background: var(--surface-sunken);
		shape-rendering: crispEdges;
	}

	rect {
		fill: var(--text-primary);
	}
</style>
