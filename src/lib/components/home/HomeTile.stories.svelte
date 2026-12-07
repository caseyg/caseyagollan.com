<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import HomeTile from './HomeTile.svelte';

	const { Story } = defineMeta({ title: 'Site/HomeTile', component: HomeTile });
</script>

<Story name="Plain">
	<HomeTile more={{ label: 'Writing', href: '#' }}><p>Stealing fonts from AI labs</p></HomeTile>
</Story>

<Story name="Blue">
	<HomeTile tone="blue"><p>Currently: building Otso.</p></HomeTile>
</Story>

<Story name="Tilted">
	<div style="display: flex; gap: 1rem; padding: 2rem;">
		<HomeTile tilt={-1.5}><p>Pinned up</p></HomeTile>
		<HomeTile tilt={1.2} tone="blue"><p>Pinned up too</p></HomeTile>
	</div>
</Story>

<Story name="Flush picture">
	<div style="width: 20rem;"><HomeTile flush><img src="/sisu.gif" alt="" style="display: block; width: 100%;" /></HomeTile></div>
</Story>

<Story name="Capped">
	<div style="width: 20rem;"><HomeTile capped><p>{'A long note that goes on and on. '.repeat(60)}</p></HomeTile></div>
</Story>
