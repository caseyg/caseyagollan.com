<script lang="ts">
	import Button from '../ui/Button.svelte';
	import FloatingBar from '../ui/FloatingBar.svelte';

	interface Props {
		/** Whether the selected blocks show their source line and kind tile; with `ondetails`, the bar has the Details switch. */
		details?: 'shown' | 'hidden' | 'mixed';
		ondetails?: (shown: boolean) => void;
		/** Whether the selected quotes are drawn as clippings (as their page prints them); with `onclipping`, the bar has the Clipping switch. */
		clipping?: 'on' | 'off' | 'mixed';
		onclipping?: (on: boolean) => void;
		/** Whether the tag panel is open; with `ontags`, the bar has Tags, for the selection. */
		tagging?: boolean;
		ontags?: () => void;
	}

	let { details, ondetails, clipping, onclipping, tagging = false, ontags }: Props = $props();
</script>

<!-- What can be done to the things selected on a table. It shows only while there is something to offer. -->
{#if (details && ondetails) || (clipping && onclipping) || ontags}
	<FloatingBar label="Selection" size="sm" class="table-selection-bar">
		{#if details && ondetails}
			<Button variant="quiet" icon="properties" pressed={details === 'shown'} onclick={() => ondetails(details !== 'shown')}>Details</Button>
		{/if}
		{#if clipping && onclipping}
			<Button variant="quiet" size="sm" icon="scissors" pressed={clipping === 'on'} onclick={() => onclipping(clipping !== 'on')}>Clipping</Button>
		{/if}
		{#if ontags}
			<Button variant="quiet" icon="hash" pressed={tagging} aria-expanded={tagging} onclick={ontags}>Tags</Button>
		{/if}
	</FloatingBar>
{/if}
