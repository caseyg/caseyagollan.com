<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ActionMenu from './ActionMenu.svelte';
	import Button from './Button.svelte';
	import FloatingBar from './FloatingBar.svelte';

	const { Story } = defineMeta({ title: 'Primitives/FloatingBar', tags: ['autodocs'] });
</script>

<!-- A bar of controls over a canvas. Arrow keys move between its buttons; Tab leaves it. -->
<Story name="Tools" asChild>
	<FloatingBar label="Tools">
		<Button variant="secondary" size="sm" icon="plus">Add</Button>
		<span class="floating-bar-divider" aria-hidden="true"></span>
		<Button variant="icon" icon="pointer" label="Select" pressed />
		<Button variant="icon" icon="hand" label="Pan" />
		<Button variant="icon" icon="sticky" label="Note" />
		<ActionMenu label="More tools" icon="shapes" iconOnly items={[{ value: 'frame', label: 'Area', icon: 'frame' }, { value: 'line', label: 'Line', icon: 'line' }]} />
	</FloatingBar>
</Story>

<!-- The small size, for a few controls in a corner. -->
<Story name="Small" asChild>
	<FloatingBar label="History and view" size="sm">
		<Button variant="icon" icon="undo" label="Undo" />
		<Button variant="icon" icon="redo" label="Redo" disabled />
		<span class="floating-bar-divider" aria-hidden="true"></span>
		<Button variant="icon" icon="fit" label="Fit to screen" />
	</FloatingBar>
</Story>

<!-- Wider than its place: it scrolls sideways rather than wrap. -->
<Story name="Too wide" asChild>
	<div style="width: 12rem">
		<FloatingBar label="Tools">
			{#each ['pointer', 'hand', 'sticky', 'type', 'pencil', 'arrow', 'eraser'] as const as icon (icon)}
				<Button variant="icon" {icon} label={icon} />
			{/each}
		</FloatingBar>
	</div>
</Story>
