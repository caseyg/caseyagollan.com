<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SortableTree from './SortableTree.svelte';

	const { Story } = defineMeta({ title: 'Primitives/SortableTree', component: SortableTree, tags: ['!autodocs'], parameters: { docs: { story: { height: '420px' } } } });
</script>

<script lang="ts">
	import type { TreeReorderRow } from './sortable-tree';

	let rows = $state<TreeReorderRow[]>([
		{ key: 'Inbox', depth: 0 },
		{ key: 'Projects', depth: 0 },
		{ key: 'Site', depth: 1 },
		{ key: 'Tags', depth: 2 },
		{ key: 'Library', depth: 1 },
		{ key: 'Reading', depth: 0 },
		{ key: 'Archive', depth: 0 }
	]);
	let value = $state<string | null>('Site');
	let flat = $state<TreeReorderRow[]>(['One', 'Two', 'Three', 'Four'].map((key) => ({ key, depth: 0 })));
	let none = $state<string | null>(null);
	let shallow = $state<TreeReorderRow[]>(['Fruit', 'Apple', 'Pear', 'Vegetables', 'Leek'].map((key, i) => ({ key, depth: [0, 1, 1, 0, 1][i] })));
</script>

<!-- Drag a row up or down, and sideways to change its level; a finger drags from the grip. With the keyboard, arrows move and select, Space picks a row up with what's under it, arrows place it, Space drops it, Escape puts it back. -->
<Story asChild name="Nested">
	<div class="frame">
		<SortableTree label="Folders" {rows} {value} onrows={(next) => (rows = next)} onselect={(key) => (value = key)}>
			{#snippet row(key)}<span data-drag-handle>⠿</span>{key}{/snippet}
		</SortableTree>
	</div>
</Story>

<Story asChild name="Flat list">
	<div class="frame">
		<SortableTree label="Steps" rows={flat} value={none} onrows={(next) => (flat = next)} onselect={(key) => (none = key)}>
			{#snippet row(key)}<span data-drag-handle>⠿</span>{key}{/snippet}
		</SortableTree>
	</div>
</Story>

<!-- Two levels at most. -->
<Story asChild name="Limited depth">
	<div class="frame">
		<SortableTree label="Groceries" rows={shallow} maxDepth={1} onrows={(next) => (shallow = next)}>
			{#snippet row(key)}<span data-drag-handle>⠿</span>{key}{/snippet}
		</SortableTree>
	</div>
</Story>

<style>
	.frame {
		max-width: 22rem;
		padding: var(--space-4);
	}
</style>
