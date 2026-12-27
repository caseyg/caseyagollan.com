<script lang="ts">
	interface Props {
		/** How many are done. */
		value: number;
		/** How many there are in all. */
		total: number;
		/** What the dots count, for assistive technology: "3 of 5 published". */
		label?: string;
	}

	let { value, total, label }: Props = $props();

	/** Past a dozen, each dot stands for a share of the whole, so a long series stays short. */
	const MAX = 12;
	const count = $derived(Math.max(0, Math.min(total, MAX)));
	const filled = $derived(total <= MAX ? Math.max(0, Math.min(value, total)) : Math.round((Math.max(0, Math.min(value, total)) / total) * MAX));
</script>

<!-- Progress through a few steps, one dot each: filled for done, hollow for to come. -->
<span class="progress-dots" role="img" aria-label={label ?? `${value} of ${total}`}>
	{#each { length: count }, index}<span class="dot" class:done={index < filled}></span>{/each}
</span>

<style>
	.progress-dots {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		vertical-align: 0.05em;
	}

	.dot {
		width: 7px;
		height: 7px;
		border: 1.5px solid var(--text-muted);
		border-radius: 50%;
		box-sizing: border-box;
	}

	.dot.done {
		border-color: currentColor;
		background: currentColor;
	}
</style>
