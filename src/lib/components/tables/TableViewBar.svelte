<script lang="ts">
	import { BARS_BUTTON, type TableBars } from '$lib/table-bars';
	import Button from '../ui/Button.svelte';
	import FloatingBar from '../ui/FloatingBar.svelte';

	interface Props {
		/** With `onundo` and `onredo`, the bar has undo and redo; without, only the view. */
		canUndo?: boolean;
		canRedo?: boolean;
		onundo?: () => void;
		onredo?: () => void;
		onfit?: () => void;
		/**
		 * Which bars float over the table. With `onbars`, the bar leads with the button that puts
		 * them away; once any are away the bar is that button alone, faint, in the same place.
		 */
		bars?: TableBars;
		onbars?: () => void;
	}

	let { canUndo = false, canRedo = false, onundo, onredo, onfit, bars = 'all', onbars }: Props = $props();
</script>

<!-- A table's history and view, apart from the tools that make things: undo, redo, fit to screen. Visitors get the view alone. It also holds the switch for which bars show. -->
<FloatingBar label="History and view" size="sm" faint={bars !== 'all'} class="table-view-bar">
	{#if onbars}
		<Button variant="icon" icon={BARS_BUTTON[bars].icon} label={BARS_BUTTON[bars].next} onclick={onbars} />
	{/if}
	{#if bars === 'all'}
		{#if onbars}<span class="floating-bar-divider" aria-hidden="true"></span>{/if}
		{#if onundo && onredo}
			<Button variant="icon" icon="undo" label="Undo" disabled={!canUndo} onclick={onundo} />
			<Button variant="icon" icon="redo" label="Redo" disabled={!canRedo} onclick={onredo} />
			<span class="floating-bar-divider" aria-hidden="true"></span>
		{/if}
		<Button variant="icon" icon="fit" label="Fit to screen" onclick={onfit} />
	{/if}
</FloatingBar>
