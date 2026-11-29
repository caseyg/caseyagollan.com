<script lang="ts">
	import { PDF_PAGE_CHOICES } from '$lib/table-menus';
	import { AREA_LAYOUTS, type AreaLayout } from '$lib/table-stack';
	import type { PdfPages } from '$lib/table-render';
	import ActionMenu from '../ui/ActionMenu.svelte';
	import Button from '../ui/Button.svelte';
	import FloatingBar from '../ui/FloatingBar.svelte';

	interface Props {
		/** Whether the selected blocks show their source line and kind tile; with `ondetails`, the bar has the Details switch. */
		details?: 'shown' | 'hidden' | 'mixed';
		ondetails?: (shown: boolean) => void;
		/** Whether the selected quotes are drawn as clippings (as their page prints them); with `onclipping`, the bar has the Clipping switch. */
		clipping?: 'on' | 'off' | 'mixed';
		onclipping?: (on: boolean) => void;
		/** Whether the one picture selected is being cropped; with `oncrop`, the bar has Crop. Unset when the selection can't be cropped. */
		crop?: 'off' | 'on';
		oncrop?: (on: boolean) => void;
		/**
		 * How the selected areas (or the area holding what is selected) set out what they hold; with
		 * `onarea`, the bar leads with the three layouts, the one in effect pressed. Unset when the selection speaks for no area.
		 */
		area?: AreaLayout | 'mixed';
		onarea?: (layout: AreaLayout) => void;
		/** Whether the tag panel is open; with `ontags`, the bar has Tags, for the selection. */
		tagging?: boolean;
		ontags?: () => void;
		/** With it, the bar has Screenshot: the selected block's page as a picture beside it. */
		onscreenshot?: (pages?: PdfPages) => void;
		/** The selected block is a PDF: in place of Screenshot, a menu of which pages to set down as pictures. */
		pdf?: boolean;
		/** A screenshot is being taken. */
		shooting?: boolean;
	}

	let { details, ondetails, clipping, onclipping, crop, oncrop, area, onarea, tagging = false, ontags, onscreenshot, pdf = false, shooting = false }: Props = $props();
</script>

<!-- What can be done to the things selected on a table. It shows only while there is something to offer. -->
{#if (details && ondetails) || (clipping && onclipping) || (crop && oncrop) || (area && onarea) || ontags || onscreenshot}
	<FloatingBar label="Selection" size="sm" class="table-selection-bar">
		{#if area && onarea}
			{#each AREA_LAYOUTS as layout (layout.value)}
				<Button variant="icon" icon={layout.icon} label={layout.label} pressed={area === layout.value} onclick={() => onarea(layout.value)} />
			{/each}
			{#if (details && ondetails) || (clipping && onclipping) || (crop && oncrop) || ontags || onscreenshot}<span class="floating-bar-divider" aria-hidden="true"></span>{/if}
		{/if}
		{#if details && ondetails}
			<Button variant="quiet" icon="properties" pressed={details === 'shown'} onclick={() => ondetails(details !== 'shown')}>Details</Button>
		{/if}
		{#if clipping && onclipping}
			<Button variant="quiet" icon="scissors" pressed={clipping === 'on'} onclick={() => onclipping(clipping !== 'on')}>Clipping</Button>
		{/if}
		{#if crop && oncrop}
			<Button variant="quiet" size="sm" icon="crop" pressed={crop === 'on'} onclick={() => oncrop(crop !== 'on')}>Crop</Button>
		{/if}
		{#if onscreenshot && pdf}
			<ActionMenu label="PDF pages" icon="camera" items={PDF_PAGE_CHOICES} side="top" disabled={shooting} onaction={(value) => onscreenshot(value as PdfPages)} />
		{:else if onscreenshot}
			<Button variant="quiet" icon="camera" disabled={shooting} aria-busy={shooting} onclick={() => onscreenshot()}>Screenshot</Button>
		{/if}
		{#if ontags}
			<Button variant="quiet" icon="hash" pressed={tagging} aria-expanded={tagging} onclick={ontags}>Tags</Button>
		{/if}
	</FloatingBar>
{/if}
