<script lang="ts">
	import Button from '../ui/Button.svelte';
	import FloatingBar from '../ui/FloatingBar.svelte';

	interface Props {
		/** Whether the selected blocks show their source line and kind tile; with `ondetails`, the bar has the Details switch. */
		details?: 'shown' | 'hidden' | 'mixed';
		ondetails?: (shown: boolean) => void;
		/** Whether the tag panel is open; with `ontags`, the bar has Tags, for the selection. */
		tagging?: boolean;
		ontags?: () => void;
		/** With it, the bar has Screenshot: the selected block's page as a picture beside it. */
		onscreenshot?: () => void;
		/** A screenshot is being taken. */
		shooting?: boolean;
	}

	let { details, ondetails, tagging = false, ontags, onscreenshot, shooting = false }: Props = $props();
</script>

<!-- What can be done to the things selected on a table. It shows only while there is something to offer. -->
{#if (details && ondetails) || ontags || onscreenshot}
	<FloatingBar label="Selection" size="sm" class="table-selection-bar">
		{#if details && ondetails}
			<Button variant="quiet" size="sm" icon="properties" pressed={details === 'shown'} onclick={() => ondetails(details !== 'shown')}>Details</Button>
		{/if}
		{#if onscreenshot}
			<Button variant="quiet" size="sm" icon="camera" disabled={shooting} aria-busy={shooting} onclick={onscreenshot}>Screenshot</Button>
		{/if}
		{#if ontags}
			<Button variant="quiet" size="sm" icon="hash" pressed={tagging} aria-expanded={tagging} onclick={ontags}>Tags</Button>
		{/if}
	</FloatingBar>
{/if}
