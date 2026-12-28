<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import Fold from './Fold.svelte';
	import FoldIndex from './FoldIndex.svelte';
	import StatTable from './StatTable.svelte';

	const { Story } = defineMeta({ title: 'Primitives/Fold', component: Fold, tags: ['!autodocs'] });

	const days = [
		{ label: 'Days with a post', values: ['61 of 362'] },
		{ label: 'Longest run', values: ['9 days'] },
		{ label: 'Longest break', values: ['143 days'] }
	];
	const voice = [
		{ label: 'Questions asked', values: ['41'] },
		{ label: 'Asides (in brackets)', values: ['18'] }
	];
	const items = [
		{ id: 'fold-days', title: 'Days', figure: '61 days', group: '2026' },
		{ id: 'fold-voice', title: 'Voice', figure: '41 questions' },
		{ id: 'fold-lengths', title: 'Lengths', figure: '58 words a post', group: 'All time' }
	];
</script>

<!-- On a narrow page a section folds to a row with its headline figure; on a wide one it is always open. -->
<Story asChild name="Rows">
	<div style="max-width:24rem">
		<Fold id="story-days" title="Days" figure="61 days" open><StatTable label="Days" rows={days} /></Fold>
		<Fold id="story-voice" title="Voice" figure="41 questions"><StatTable label="Voice" rows={voice} /></Fold>
		<Fold id="story-lengths" title="Lengths" figure="58 words a post"><StatTable label="Lengths" rows={days} /></Fold>
	</div>
</Story>

<!-- On a wide page the rows are an index beside the open sections, marking the one being read. -->
<Story asChild name="With an index">
	<div style="display:grid;grid-template-columns:minmax(0,16rem) minmax(0,1fr);gap:3rem;align-items:start">
		<FoldIndex label="Sections" {items} />
		<div>
			<Fold id="fold-days" title="Days" figure="61 days" open><StatTable label="Days" rows={days} /></Fold>
			<Fold id="fold-voice" title="Voice" figure="41 questions"><StatTable label="Voice" rows={voice} /></Fold>
			<Fold id="fold-lengths" title="Lengths" figure="58 words a post"><StatTable label="Lengths" rows={days} /></Fold>
		</div>
	</div>
</Story>
