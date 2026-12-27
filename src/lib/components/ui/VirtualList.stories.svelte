<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import VirtualList from './VirtualList.svelte';

	const { Story } = defineMeta({ title: 'Primitives/VirtualList', component: VirtualList, tags: ['!autodocs'] });

	/** Every row is guessed to be 60 pixels tall; most are taller. */
	const sizes = Array.from({ length: 5000 }, () => 60);
	const heads = sizes.map((_, i) => i - (i % 10));
</script>

<Story asChild name="Rows of any height">
	<VirtualList {sizes}>
		{#snippet row(i)}<p style="margin: 0; padding: var(--space-3) 0; border-bottom: 1px solid var(--border)">Row {i + 1}. {'Some words. '.repeat((i * 7) % 40)}</p>{/snippet}
	</VirtualList>
</Story>

<Story asChild name="Under headings">
	<VirtualList {sizes} {heads}>
		{#snippet row(i)}
			{#if i % 10 === 0}
				<h2 style="position: sticky; top: 0; margin: var(--space-3) 0; background: var(--bg-primary)">Part {i / 10 + 1}</h2>
			{:else}
				<p style="margin: 0; padding: var(--space-3) 0">Row {i}. {'Some words. '.repeat((i * 7) % 40)}</p>
			{/if}
		{/snippet}
	</VirtualList>
</Story>
