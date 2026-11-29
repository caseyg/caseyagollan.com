<script lang="ts">
	import Button from '../ui/Button.svelte';
	import FloatingBar from '../ui/FloatingBar.svelte';

	interface Props {
		/** Whether the selected blocks show their source line and kind tile; with `ondetails`, the bar has the Details switch. */
		details?: 'shown' | 'hidden' | 'mixed';
		ondetails?: (shown: boolean) => void;
		/** Whether the one picture selected is being cropped; with `oncrop`, the bar has Crop. Unset when the selection can't be cropped. */
		crop?: 'off' | 'on';
		oncrop?: (on: boolean) => void;
		/** Whether the tag panel is open; with `ontags`, the bar has Tags, for the selection. */
		tagging?: boolean;
		ontags?: () => void;
	}

	let { details, ondetails, crop, oncrop, tagging = false, ontags }: Props = $props();
</script>

<!-- What can be done to the things selected on a table. It shows only while there is something to offer. -->
{#if (details && ondetails) || (crop && oncrop) || ontags}
	<FloatingBar label="Selection" size="sm" class="table-selection-bar">
		{#if details && ondetails}
			<Button variant="quiet" size="sm" icon="properties" pressed={details === 'shown'} onclick={() => ondetails(details !== 'shown')}>Details</Button>
		{/if}
		{#if crop && oncrop}
			<Button variant="quiet" size="sm" icon="crop" pressed={crop === 'on'} onclick={() => oncrop(crop !== 'on')}>Crop</Button>
		{/if}
		{#if ontags}
			<Button variant="quiet" size="sm" icon="hash" pressed={tagging} aria-expanded={tagging} onclick={ontags}>Tags</Button>
		{/if}
	</FloatingBar>
{/if}
