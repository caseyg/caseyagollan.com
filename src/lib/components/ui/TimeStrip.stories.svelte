<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import TimeStrip from './TimeStrip.svelte';

	const { Story } = defineMeta({ title: 'Primitives/TimeStrip', component: TimeStrip, tags: ['!autodocs'] });
	const steady = Array.from({ length: 96 }, (_, i) => (i * 7) % 5);
	const bursts = Array.from({ length: 96 }, (_, i) => (i % 24 < 3 ? 12 - (i % 24) * 4 : 0));
</script>

<!-- When something happened, in a table cell: one mark per month that has any, stronger where there were more. -->
<Story asChild name="Steady">
	<div style="width:12rem"><TimeStrip values={steady} label="Posted in most months" /></div>
</Story>
<Story asChild name="In bursts">
	<div style="width:12rem"><TimeStrip values={bursts} /></div>
</Story>
<Story asChild name="Once">
	<div style="width:12rem"><TimeStrip values={Array.from({ length: 96 }, (_, i) => (i === 60 ? 1 : 0))} /></div>
</Story>
<Story asChild name="Empty">
	<div style="width:12rem"><TimeStrip values={Array(96).fill(0)} /></div>
</Story>
