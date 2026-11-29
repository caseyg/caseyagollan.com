<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import TableControls from './TableControls.svelte';

	const { Story } = defineMeta({ title: 'Tables/TableControls', parameters: { layout: 'fullscreen' } });

	const noop = () => {};
	const owner = { editable: true, canUndo: true, canRedo: false, onundo: noop, onredo: noop, onfit: noop, onadd: noop, onmedia: noop, onlayout: noop, onautolayout: noop, onmindmap: noop, ontags: noop, ondetails: noop, voice: { status: 'off' as const, correct: true, arrange: false }, onvoice: noop };
</script>

<script lang="ts">
	let tool = $state('select');
	let geo = $state<string>();
	const pick = (next: string, shape?: string) => { tool = next; geo = shape; };
</script>

<!--
	Everything along the bottom of a table. The tools sit in the middle; undo, redo and fit to
	screen in the left corner. Nothing about the document (publishing, posts, tags, saving) is
	here: that is `Tables/TableDocumentMenu`, beside the table's name.
-->
<Story name="Owner" asChild>
	<div class="table"><TableControls {...owner} {tool} {geo} ontool={pick} /></div>
</Story>

<!-- With blocks selected, what can be done to them shows just above the tools. -->
<Story name="Blocks selected" asChild>
	<div class="table"><TableControls {...owner} {tool} {geo} ontool={pick} selection={[{ id: 'a', type: 'post' }, { id: 'b', type: 'book' }]} details="shown" /></div>
</Story>

<!-- One block with a page selected, for Casey: Screenshot sets a picture of the whole page beside it, joined by an arrow. -->
<Story name="A link selected" asChild>
	<div class="table"><TableControls {...owner} {tool} {geo} ontool={pick} selection={[{ id: 'a', type: 'link' }]} details="shown" onscreenshot={noop} /></div>
</Story>

<!-- While the screenshot is being taken the button waits. -->
<Story name="Taking a screenshot" asChild>
	<div class="table"><TableControls {...owner} {tool} {geo} ontool={pick} selection={[{ id: 'a', type: 'link' }]} details="shown" onscreenshot={noop} shooting /></div>
</Story>

<!-- A narrow table, as on a phone: history and view move up above the tools, which keep three as buttons and the rest under More. -->
<Story name="Phone" asChild>
	<div class="table phone"><TableControls {...owner} {tool} {geo} ontool={pick} /></div>
</Story>

<Story name="Phone, blocks selected" asChild>
	<div class="table phone"><TableControls {...owner} {tool} {geo} ontool={pick} selection={[{ id: 'a', type: 'post' }]} details="hidden" /></div>
</Story>

<Story name="Phone, a link selected" asChild>
	<div class="table phone"><TableControls {...owner} {tool} {geo} ontool={pick} selection={[{ id: 'a', type: 'link' }]} details="hidden" onscreenshot={noop} /></div>
</Story>

<!-- Visitors can only fit the view. -->
<Story name="Visitor" asChild>
	<div class="table"><TableControls onfit={noop} /></div>
</Story>

<style>
	.table { position: relative; height: 36rem; background: var(--bg-primary); }
	.table.phone { width: 390px; margin: 0 auto; border-inline: 1px solid var(--border); }
</style>
