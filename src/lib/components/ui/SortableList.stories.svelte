<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SortableList from './SortableList.svelte';

	const { Story } = defineMeta({ title: 'Primitives/SortableList', component: SortableList, tags: ['!autodocs'], parameters: { docs: { story: { height: '360px' } } } });
</script>

<script lang="ts">
	let steps = $state(['Write', 'Read it aloud', 'Cut a third', 'Title', 'Post']);
	let piles = $state(['Paper', 'Ink', 'Pull request #25', 'Glue']);
	let groups = $state(['Write', 'Title', '# Later', 'Cut a third', '# Never']);
	let drafts = $state(['Otso for reMarkable', 'Ftrain 2026', 'Pull request #25', 'The only secure computer']);
</script>

<!-- Drag an item by its grip; a finger elsewhere on it scrolls. With the keyboard, Tab to a grip, Space picks the item up, arrows (Home, End) move it, Space drops it, Escape puts it back. -->
<Story asChild name="List">
	<div class="frame">
		<SortableList label="Steps" order={steps} onorder={(next) => (steps = next)}>
			{#snippet item(key)}<span class="text">{key}</span>{/snippet}
		</SortableList>
	</div>
</Story>

<!-- A locked item keeps its place and its grip does nothing; the others move past it. Items keep their own links. -->
<Story asChild name="Locked item and links">
	<div class="frame">
		<SortableList label="Drafts" order={drafts} locked={['Pull request #25']} onorder={(next) => (drafts = next)}>
			{#snippet item(key)}<a class="text" href="#{key}">{key}</a>{/snippet}
		</SortableList>
	</div>
</Story>

<!-- With `oncombine`, an item dropped onto the middle of another joins it; over its edges the list sorts as ever. With the keyboard, Right puts the item picked up onto the one above. One item here takes none. -->
<Story asChild name="Dropping onto">
	<div class="frame">
		<SortableList label="Supplies" order={piles} combinable={(_, onto) => onto !== 'Pull request #25'} onorder={(next) => (piles = next)} oncombine={(key, onto) => (piles = piles.filter((one) => one !== key).map((one) => (one === onto ? `${onto} + ${key}` : one)))}>
			{#snippet item(key)}<span class="text">{key}</span>{/snippet}
		</SortableList>
	</div>
</Story>

<!-- Headings split one list into groups: an item dragged past one, or moved past it with the arrows, joins the next group. A group can be empty. -->
<Story asChild name="Groups under headings">
	<div class="frame">
		<SortableList label="Steps" order={groups} headings={['# Later', '# Never']} onorder={(next) => (groups = next)}>
			{#snippet item(key)}<span class="text">{key.replace('# ', '')}</span>{/snippet}
		</SortableList>
	</div>
</Story>

<style>
	.frame { max-width: 22rem; padding: var(--space-4); }
	.text { flex: 1; padding: var(--space-1) var(--space-2); font-size: var(--fs-sm); color: inherit; }
</style>
