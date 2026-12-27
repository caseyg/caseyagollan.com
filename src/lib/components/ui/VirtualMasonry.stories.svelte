<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import VirtualMasonry from './VirtualMasonry.svelte';

	const { Story } = defineMeta({ title: 'Primitives/VirtualMasonry', component: VirtualMasonry, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });

	const shapes = Array.from({ length: 5000 }, (_, i) => 0.5 + ((i * 7919) % 100) / 80);
</script>

<!-- Five thousand tiles, of which only those near the window exist. -->
<Story asChild name="Default">
	<div style="padding:var(--space-4)"><VirtualMasonry {shapes} label="Numbers">{#snippet item(i)}<span style="padding:var(--space-2)">{i + 1}</span>{/snippet}</VirtualMasonry></div>
</Story>
<Story asChild name="Short">
	<div style="padding:var(--space-4)"><VirtualMasonry shapes={shapes.slice(0, 3)} label="Numbers">{#snippet item(i)}<span style="padding:var(--space-2)">{i + 1}</span>{/snippet}</VirtualMasonry></div>
</Story>
