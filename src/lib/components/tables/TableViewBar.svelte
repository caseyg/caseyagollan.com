<script lang="ts">
	import Button from '../ui/Button.svelte';
	import FloatingBar from '../ui/FloatingBar.svelte';

	interface Props {
		/** With `onundo` and `onredo`, the bar has undo and redo; without, only the view. */
		canUndo?: boolean;
		canRedo?: boolean;
		onundo?: () => void;
		onredo?: () => void;
		onfit?: () => void;
	}

	let { canUndo = false, canRedo = false, onundo, onredo, onfit }: Props = $props();
</script>

<!-- A table's history and view, apart from the tools that make things: undo, redo, fit to screen. Visitors get the view alone. -->
<FloatingBar label="History and view" size="sm" class="table-view-bar">
	{#if onundo && onredo}
		<Button variant="icon" icon="undo" label="Undo" disabled={!canUndo} onclick={onundo} />
		<Button variant="icon" icon="redo" label="Redo" disabled={!canRedo} onclick={onredo} />
		<span class="floating-bar-divider" aria-hidden="true"></span>
	{/if}
	<Button variant="icon" icon="fit" label="Fit to screen" onclick={onfit} />
</FloatingBar>
