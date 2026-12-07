<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import PinBoard from './PinBoard.svelte';
	import HomeTile from './HomeTile.svelte';

	const { Story } = defineMeta({ title: 'Site/PinBoard', component: PinBoard, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });

	type Note = { text: string; tone: 'plain' | 'blue' };
	const pins: { key: string; value: Note; x: number; y: number; w: number; tilt: number }[] = [
		{ key: 'a', value: { text: 'Stealing fonts from AI labs', tone: 'plain' }, x: 0.05, y: 1, w: 20, tilt: -2 },
		{ key: 'b', value: { text: 'Casey Gollan, New York City', tone: 'blue' }, x: 0.45, y: 3, w: 16, tilt: 1.5 },
		{ key: 'c', value: { text: 'Currently: building Otso', tone: 'plain' }, x: 0.9, y: 0, w: 14, tilt: 3 },
		{ key: 'd', value: { text: 'This is a test', tone: 'plain' }, x: 0.3, y: 10, w: 18, tilt: -1 }
	];
</script>

<Story name="Scattered">
	<div style="padding: 2rem;">
		<PinBoard {pins} height={20} label="Pieces">
			{#snippet item(value)}<HomeTile tone={value.tone}><p>{value.text}</p></HomeTile>{/snippet}
		</PinBoard>
	</div>
</Story>
