<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import HillChart, { type HillChartDot } from './HillChart.svelte';

	const { Story } = defineMeta({ title: 'Primitives/HillChart', component: HillChart, tags: ['!autodocs'] });

	const start: HillChartDot[] = [
		{ key: 'a', label: 'Notes on keeping a wiki in public', x: 22, href: '#a' },
		{ key: 'b', label: 'What tables are for', x: 46, href: '#b' },
		{ key: 'c', label: '2026-11-28 Changelog', x: 71, href: '#c' },
		{ key: 'd', label: 'A reply about feeds', x: 90, href: '#d' }
	];
	const stacked: HillChartDot[] = [
		{ key: 'a', label: 'First idea', x: 0 },
		{ key: 'b', label: 'Second idea', x: 0 },
		{ key: 'c', label: 'Third idea', x: 1 },
		{ key: 'd', label: 'A draft with a very long title that has to be cut short somewhere', x: 50 },
		{ key: 'e', label: 'Nearly out the door', x: 100 }
	];
	const pile: HillChartDot[] = [
		...Array.from({ length: 24 }, (_, index) => ({ key: `new-${index}`, label: `Idea ${index + 1}, not placed yet`, x: 0, href: `#new-${index}` })),
		...start,
		...Array.from({ length: 9 }, (_, index) => ({ key: `out-${index}`, label: `Nearly sent ${index + 1}`, x: 100, href: `#out-${index}` }))
	];
	const lost: HillChartDot[] = [
		{ key: 'a', label: 'Started', x: 4 },
		{ key: 'b', label: 'Lost', x: 30 },
		{ key: 'c', label: 'More lost', x: 55 },
		{ key: 'd', label: 'Found it again', x: 80 },
		{ key: 'e', label: 'Sent', x: 97 }
	];
</script>

<script lang="ts">
	let dots = $state(start);
	let last = $state('nothing yet');
	const move = (key: string, x: number) => { dots = dots.map((dot) => (dot.key === key ? { ...dot, x } : dot)); last = `${key} to ${x}`; };
</script>

<!-- What a visitor sees: dots only. Hover, focus or tap one for its label. -->
<Story name="Read only" args={{ dots: start, label: 'Drafts in progress' }} />

<!-- Editable: drag a dot along the scribble (it keeps to its strand where strands cross, so it winds through the loops), or focus it and press Left and Right (Shift for bigger steps, Home and End for the ends). A press without a drag follows the dot's link; a right-click reports `onmenu`. -->
<Story asChild name="Editable">
	<HillChart {dots} label="Drafts" editable onmove={move} onmenu={(key) => (last = `menu for ${key}`)} />
	<p class="said">Last: {last}</p>
</Story>

<!-- The one the page is about is larger, with a stronger label. -->
<Story name="Current" args={{ dots: start.map((dot) => ({ ...dot, current: dot.key === 'b' })), label: 'Drafts', editable: true }} />

<!-- Dots at one place stack upward; long labels are cut; labels past the middle read back toward it. -->
<Story name="Stacked and long" args={{ dots: stacked, label: 'Drafts', editable: true }} />

<!-- More dots at one place than fit above it: the stack goes on in columns toward the middle, inside the chart, with a label for one dot at a time. -->
<Story name="A pile at each end" args={{ dots: pile, label: 'Drafts in progress' }} />
<Story name="A pile at each end, editable" args={{ dots: pile, label: 'Drafts', editable: true }} />
<Story name="A pile, phone" args={{ dots: pile, label: 'Drafts in progress' }} globals={{ viewport: { value: 'mobile1' } }} />

<!-- Less height, for a panel. -->
<Story name="Compact" args={{ dots: start, label: 'Drafts', editable: true, compact: true }} />

<!-- One draft at each stretch: the idea, deep in the tangle, and on the way out. -->
<Story name="Along the way" args={{ dots: lost, label: 'Drafts', editable: true }} />

<Story name="Empty" args={{ dots: [], label: 'Drafts' }} />

<Story name="Phone" args={{ dots: stacked, label: 'Drafts', editable: true }} globals={{ viewport: { value: 'mobile1' } }} />

<style>
	.said { color: var(--text-muted); font-size: var(--fs-sm); }
</style>
