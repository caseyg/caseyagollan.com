<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import Button from './Button.svelte';
	import Spinner from './Spinner.svelte';

	interface Props {
		/** Adds the next part to the list above; a rejection offers to try again. */
		onmore: () => Promise<void>;
		/** What is on its way, for screen readers. */
		label: string;
	}

	let { onmore, label }: Props = $props();

	let failed = $state(false);

	/** Asks for more while the end of the list is within a couple of screens of the window. */
	const watch: Attachment = (end) => {
		let busy = false;
		let near = false;
		const observer = new IntersectionObserver(
			async ([entry]) => {
				near = entry.isIntersecting;
				if (!near || busy) return;
				busy = true;
				try {
					await onmore();
				} catch {
					failed = true;
				}
				busy = false;
				// Watching afresh tells whether the end is still near, now that the list is longer.
				observer.unobserve(end);
				if (end.isConnected) observer.observe(end);
			},
			{ rootMargin: '1600px 0px' }
		);
		observer.observe(end);
		return () => observer.disconnect();
	};
</script>

<!--
	The end of a list that grows as it is read. Drawn after the list for as long as there is more; the
	page leaves it out once there is none, and gives its page links in a `noscript` for browsers without script.
-->
<div class="more">
	{#if failed}
		<Button onclick={() => (failed = false)}>Try again</Button>
	{:else}
		<span {@attach watch}><Spinner {label} size={28} /></span>
	{/if}
</div>

<style>
	.more {
		display: flex;
		justify-content: center;
		padding-block: var(--space-6);
	}
</style>
