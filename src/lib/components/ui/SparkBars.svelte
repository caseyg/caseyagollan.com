<script lang="ts">
	interface Props {
		/** One count per equal span of time, oldest first. A span given as a list is stacked from the baseline in that order (bars only), each place in its own strength of the ink. */
		values: (number | number[])[];
		/** `bars` rise with the count; `cells` are squares that darken with it and wrap onto more lines. */
		shape?: 'bars' | 'cells';
		/** Said in place of the picture, such as "312 posts in two years". Without it the picture is decoration. */
		label?: string;
	}

	let { values, shape = 'bars', label }: Props = $props();

	const parts = (value: number | number[]) => (Array.isArray(value) ? value : [value]);
	const total = (value: number | number[]) => parts(value).reduce((sum, part) => sum + part, 0);
	const most = $derived(Math.max(1, ...values.map(total)));
	// The square root keeps a single post visible beside a busy month.
	const share = (value: number | number[]) => (total(value) ? Math.sqrt(total(value) / most) : 0);
	const stacked = $derived(shape === 'bars' && values.some(Array.isArray));
</script>

<!-- A few counts drawn small in the one ink, to sit in a tile or beside a heading. Nothing to point at: the page it leads to has the figures. -->
<span class="spark-bars spark-bars--{shape}" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
	{#each values as value, index (index)}
		<span class="mark" class:stack={stacked} class:none={!total(value)} style:--share={share(value)}>
			{#if stacked}{#each parts(value) as part, at (at)}{#if part}<span class="part part-{Math.min(at, 4)}" style:flex-grow={part}></span>{/if}{/each}{/if}
		</span>
	{/each}
</span>

<style>
	.spark-bars {
		display: flex;
		width: 100%;
		height: 100%;
		min-height: 1rem;
	}

	.spark-bars--bars {
		align-items: flex-end;
		gap: 2px;
	}

	.spark-bars--bars .mark {
		flex: 1 1 0;
		min-width: 1px;
		height: max(2px, calc(var(--share) * 100%));
		border-radius: 1px 1px 0 0;
		background: var(--chart-ink);
		opacity: calc(0.45 + 0.55 * var(--share));
	}

	.spark-bars--bars .mark.none {
		opacity: 0.22;
	}

	/* Stacked: the bar is only a column for its parts, the first at the baseline, each kind a strength of the ink. */
	.spark-bars--bars .mark.stack:not(.none) {
		display: flex;
		flex-direction: column-reverse;
		gap: 1px;
		overflow: hidden;
		background: none;
		opacity: 1;
	}

	.part {
		flex: 1 1 0;
		min-height: 1px;
		background: var(--chart-ink);
	}

	.part-1 { opacity: 0.72; }
	.part-2 { opacity: 0.5; }
	.part-3 { opacity: 0.34; }
	.part-4 { opacity: 0.22; }

	.spark-bars--cells {
		flex-wrap: wrap;
		align-content: flex-end;
		gap: 3px;
	}

	.spark-bars--cells .mark {
		width: 0.75rem;
		height: 0.75rem;
		border-radius: 2px;
		background: var(--chart-ink);
		opacity: calc(0.2 + 0.8 * var(--share));
	}

	.spark-bars--cells .mark.none {
		background: none;
		box-shadow: inset 0 0 0 1px var(--border);
		opacity: 1;
	}
</style>
