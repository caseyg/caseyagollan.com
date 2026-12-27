<script lang="ts">
	import { ProgressDots } from '$lib/components/ui';
	import type { SeriesProgress } from '$lib/tag-outline';

	interface Props {
		progress: SeriesProgress;
		/** Dots alone, the count only for assistive technology: for a chip. */
		compact?: boolean;
	}

	let { progress, compact = false }: Props = $props();
	const words = $derived(`${progress.published} of ${progress.total}`);
</script>

<!-- How far a series has come: a dot per piece, filled once published, and the count. -->
<span class="series-progress">
	<ProgressDots value={progress.published} total={progress.total} label="{words} published" />
	{#if !compact}<span class="count" aria-hidden="true">{words}</span>{/if}
</span>

<style>
	.series-progress {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		white-space: nowrap;
	}

	.count {
		color: var(--text-muted);
		font-size: var(--fs-sm);
		font-variant-numeric: tabular-nums;
	}
</style>
