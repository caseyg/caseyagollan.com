<script lang="ts">
	interface Props {
		/** One count per equal span of time, oldest first. */
		values: number[];
		/** `bars` rise with the count; `cells` are squares that darken with it and wrap onto more lines. */
		shape?: 'bars' | 'cells';
		/** Said in place of the picture, such as "312 posts in two years". Without it the picture is decoration. */
		label?: string;
	}

	let { values, shape = 'bars', label }: Props = $props();

	const most = $derived(Math.max(1, ...values));
	// The square root keeps a single post visible beside a busy month.
	const share = (value: number) => (value ? Math.sqrt(value / most) : 0);
</script>

<!-- A few counts drawn small in the one ink, to sit in a tile or beside a heading. Nothing to point at: the page it leads to has the figures. -->
<span class="spark-bars spark-bars--{shape}" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
	{#each values as value, index (index)}<span class="mark" class:none={!value} style:--share={share(value)}></span>{/each}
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
