<script lang="ts">
	import type { When } from '$lib/post-facts';

	/** A calendar page: the month over the day, for an event's or a leg's date. The time is said elsewhere. */
	let { when }: { when: When } = $props();
</script>

<span class="date-badge" aria-hidden="true">
	<span class="month">{when.month}</span>
	<span class="day">{when.day}</span>
</span>

<style>
	.date-badge {
		display: flex;
		flex-direction: column;
		align-items: center;
		width: 2.75rem;
		overflow: hidden;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-md);
		background: var(--bg-primary);
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}

	.month {
		width: 100%;
		padding: 0.2rem 0;
		background: var(--text-primary);
		color: var(--bg-primary);
		font-size: var(--fs-2xs);
		font-weight: var(--fw-semibold);
		letter-spacing: var(--tracking-wide);
		text-align: center;
		text-transform: uppercase;
	}

	.day {
		padding: 0.3rem 0 0.35rem;
		font-size: var(--fs-lg);
		font-weight: var(--fw-semibold);
	}
</style>
