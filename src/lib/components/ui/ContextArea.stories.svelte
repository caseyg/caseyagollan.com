<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import { ContextArea } from '.';

	const { Story } = defineMeta({ title: 'Primitives/ContextArea', component: ContextArea, tags: ['!autodocs'] });

	let last = $state('');
	const items = [
		{ value: 'edit', label: 'Edit', icon: 'pencil' as const },
		{ value: 'link', label: 'Add link…', icon: 'link' as const }
	];
</script>

<!-- Right-click the words, or hold a finger on them. The link keeps the browser's own menu. -->
<Story asChild name="Right-click or hold">
	<div style="max-width: 28rem">
		<ContextArea {items} title="Outside work" onAction={(value) => (last = value)}>
			<p style="margin: 0">Knowledge gardening in Obsidian, writing personal software, and <a href="https://cag.wiki">a wiki</a>.</p>
		</ContextArea>
		<p aria-live="polite">{last}</p>
	</div>
</Story>

<Story asChild name="Off">
	<div style="max-width: 28rem">
		<ContextArea {items} enabled={false} onAction={() => {}}>
			<p style="margin: 0">Knowledge gardening in Obsidian, writing personal software.</p>
		</ContextArea>
	</div>
</Story>
