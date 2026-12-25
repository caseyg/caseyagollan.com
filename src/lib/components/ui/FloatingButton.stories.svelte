<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import FloatingBar from './FloatingBar.svelte';
	import FloatingButton from './FloatingButton.svelte';
	import Button from './Button.svelte';

	const { Story } = defineMeta({
		title: 'Primitives/FloatingButton',
		component: FloatingButton,
		parameters: { layout: 'fullscreen', docs: { story: { height: '320px', inline: false } } },
		args: { icon: 'volume', label: 'Turn sound off' }
	});
</script>

<!--
	The buttons that float over the page's corners, such as sound at bottom left.
	Each is a floating bar holding one control: the bar's height, corners, hairline and shadow, and
	the same distance from the edges as the navigation.
-->
<Story name="In place" />

<Story name="Busy" args={{ busy: true, busyLabel: 'writing' }} />

<Story name="Pressed" args={{ icon: 'volume', label: 'Turn sound off', pressed: true }} />

<!-- Round, for the one thing a page is for doing: a table's Add on a phone, down where a thumb is. -->
<Story name="Round" args={{ icon: 'plus', label: 'Add', round: true }} />

<Story name="Round, pressed" args={{ icon: 'plus', label: 'Add', round: true, pressed: true }} />

<!-- With words after the icon, it says something: who else is here. -->
<Story name="With words">
	{#snippet template()}
		<FloatingButton icon="eye">1 other here</FloatingButton>
	{/snippet}
</Story>

<!-- Beside a floating bar: one height, one outline. -->
<Story name="Beside a bar">
	{#snippet template()}
		<div class="row">
			<FloatingBar label="View">
				<Button variant="icon" icon="undo" label="Undo" />
				<Button variant="icon" icon="redo" label="Redo" />
			</FloatingBar>
			<FloatingButton icon="eye">3 others here</FloatingButton>
			<FloatingButton icon="plus" label="Add" />
		</div>
	{/snippet}
</Story>

<!-- Two in one corner: the second stands beside the first, as far from it as that is from the edge. -->
<Story name="Two in a corner">
	{#snippet template()}
		<div class="page">The page behind the buttons</div>
		<FloatingButton corner="bottom-right" icon="plus" label="Add" />
		<FloatingButton corner="bottom-right" beside icon="eye">1 other here</FloatingButton>
	{/snippet}
</Story>

<!-- One in each bottom corner. -->
<Story name="Both corners">
	{#snippet template()}
		<div class="page">The page behind the buttons</div>
		<FloatingButton corner="bottom-left" icon="volume" label="Turn sound off" />
		<FloatingButton corner="bottom-right" icon="plus" label="Add" />
	{/snippet}
</Story>

<!-- Where the bottom belongs to a page's own bars, buttons wait under the navigation. -->
<Story name="Under the navigation">
	{#snippet template()}
		<div class="page">The page behind the button</div>
		<FloatingButton corner="top-right" icon="plus" label="Add" busy />
		<FloatingButton corner="top-right" beside icon="eye">1 other here</FloatingButton>
	{/snippet}
</Story>

<!-- A menu opened over the corner has it while it is open: the buttons there are put away, so its close button is in reach. -->
<Story name="Under an open menu">
	{#snippet template()}
		<div class="page">The page behind the menu</div>
		<FloatingButton corner="top-right" icon="plus" label="Add" />
		<FloatingButton corner="top-right" beside icon="eye">1 other here</FloatingButton>
		<FloatingButton corner="bottom-left" icon="volume" label="Turn sound off" />
		<div class="menu" data-covers="top-right"><Button variant="icon" size="sm" icon="close" label="Close" /></div>
	{/snippet}
</Story>

<Story name="Both corners on a phone" parameters={{ viewport: { defaultViewport: 'mobile1' } }}>
	{#snippet template()}
		<div class="page">The page behind the buttons</div>
		<FloatingButton corner="bottom-left" icon="volume-off" label="Turn sound on" />
		<FloatingButton corner="bottom-right" icon="plus" label="Add" />
	{/snippet}
</Story>

<style>
	.menu {
		position: fixed;
		top: calc(var(--nav-lane) + var(--space-2));
		right: var(--space-2);
		left: var(--space-2);
		display: flex;
		justify-content: flex-end;
		height: 10rem;
		padding: var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--bg-primary);
	}

	.row {
		display: flex;
		gap: var(--nav-inset);
		padding: var(--space-5);
	}

	.page {
		display: grid;
		place-items: center;
		min-height: 100vh;
		color: var(--text-muted);
	}
</style>
