<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import TableSelectionBar from './TableSelectionBar.svelte';
	import TableToolbar from './TableToolbar.svelte';
	import TableViewBar from './TableViewBar.svelte';

	type Tools = Omit<ComponentProps<typeof TableToolbar>, 'compact'>;

	interface Props extends Tools {
		/** The owner gets the tools; visitors only fit the view. */
		editable?: boolean;
		canUndo?: boolean;
		canRedo?: boolean;
		onundo?: () => void;
		onredo?: () => void;
		onfit?: () => void;
		/** Whether the selected blocks show their details; with `ondetails`, a Details switch shows while blocks are selected. */
		details?: 'shown' | 'hidden' | 'mixed';
		ondetails?: (shown: boolean) => void;
		/** Whether the one picture selected is being cropped; with `oncrop`, Crop shows while a picture is selected. */
		crop?: 'off' | 'on';
		oncrop?: (on: boolean) => void;
		/** Whether the tag panel is open. With `ontags`, Tags shows while something is selected. */
		tagging?: boolean;
		ontags?: () => void;
		/** Draws the narrow arrangement whatever the width, for a story. */
		compact?: boolean;
	}

	let { editable = false, canUndo, canRedo, onundo, onredo, onfit, details, ondetails, crop, oncrop, tagging, ontags, compact: forced, selection = [], ...tools }: Props = $props();

	let width = $state(0);
	/** Below this the tools take the whole row, so history and view move up above them. */
	const stacked = $derived(forced || (width > 0 && width < 860));
	/** Below this the bar keeps fewer tools as buttons. */
	const compact = $derived(forced || (width > 0 && width < 560));
</script>

<!--
	Everything that floats along the bottom of a table: the tools in the middle, history and view
	in the left corner, and, while something is selected, what can be done to it just above the
	tools. On a narrow table the corner bar moves up above the tools.
-->
<div class="table-controls" class:stacked bind:clientWidth={width}>
	<div class="view"><TableViewBar {canUndo} {canRedo} onundo={editable ? onundo : undefined} onredo={editable ? onredo : undefined} {onfit} /></div>
	{#if editable}
		{#if selection.length}
			<div class="selection"><TableSelectionBar {details} {ondetails} {crop} {oncrop} {tagging} {ontags} /></div>
		{/if}
		<div class="tools"><TableToolbar {...tools} {selection} {compact} /></div>
	{/if}
</div>

<style>
	.table-controls {
		position: absolute;
		z-index: var(--z-sticky);
		left: 0;
		right: 0;
		bottom: var(--space-4);
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		grid-template-areas:
			'. selection .'
			'view tools .';
		align-items: end;
		gap: var(--space-2);
		padding: 0 var(--space-4);
		/* Only the bars take the pointer: the table between them stays the table. */
		pointer-events: none;
	}

	.table-controls > * {
		min-width: 0;
		pointer-events: auto;
	}

	.view {
		grid-area: view;
		justify-self: start;
	}

	.selection {
		grid-area: selection;
		justify-self: center;
	}

	.tools {
		grid-area: tools;
		justify-self: center;
		max-width: 100%;
	}

	.table-controls.stacked {
		grid-template-columns: auto minmax(0, 1fr);
		grid-template-areas:
			'view selection'
			'tools tools';
		padding: 0 var(--space-2);
	}

	.stacked .selection {
		justify-self: end;
	}

	@media (max-width: 600px) {
		/* Above tldraw's watermark, which the licence needs to stay visible. */
		.table-controls {
			bottom: 3rem;
		}
	}
</style>
