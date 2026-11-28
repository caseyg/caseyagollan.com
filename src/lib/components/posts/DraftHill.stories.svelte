<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import { applyHillAction, demoHillItems, publicDots, type HillAction } from '$lib/draft-hill';
	import DraftHill from './DraftHill.svelte';

	const { Story } = defineMeta({ title: 'Posts/DraftHill', component: DraftHill, tags: ['!autodocs'] });
	const sample = demoHillItems();
</script>

<script lang="ts">
	let items = $state(sample);
	const act = (action: HillAction) => (items = applyHillAction(items, action));
</script>

<!-- At the top of /posts for a visitor: dots, and a title on hover, focus or tap. Hidden drafts are not sent at all. -->
<Story name="Visitor" args={{ dots: publicDots(sample) }} />

<!-- As /posts shows it: a "Drafts" heading with a sparkline of the hill; pressing it unfolds the chart. -->
<Story name="Folded" args={{ dots: publicDots(sample), collapsible: true }} />
<Story name="Unfolded" args={{ dots: publicDots(sample), collapsible: true, open: true }} />
<Story asChild name="Owner, under the heading">
	<DraftHill {items} owner collapsible open onaction={act} />
</Story>

<!-- For Casey: drag a dot to say how far along a draft is, press it to open the draft, right-click it for Open, Move up, Move down and Hide. The line under the chart opens the list, where the handle reorders (drag, or Up and Down) and the eye hides or shows. -->
<Story asChild name="Owner">
	<DraftHill {items} owner onaction={act} />
</Story>

<Story asChild name="Owner, list open">
	<DraftHill {items} owner listOpen onaction={act} />
</Story>

<!-- In the composer's Hill chart panel: compact, the list open, the draft being written marked, with its own switch. A new draft starts hidden. -->
<Story asChild name="In the composer">
	<div style:max-width="26rem"><DraftHill {items} owner compact listOpen currentKey="c:demo-2" onaction={act} /></div>
</Story>

<Story asChild name="In the composer, a new draft">
	<div style:max-width="26rem"><DraftHill {items} owner compact listOpen currentKey="c:demo-4" onaction={act} /></div>
</Story>

<Story name="A change that was not saved" args={{ items: sample, owner: true, notice: 'That change wasn’t saved.' }} />

<Story name="No drafts" args={{ items: [], owner: true }} />

<Story asChild name="Phone" globals={{ viewport: { value: 'mobile1' } }}>
	<DraftHill {items} owner listOpen onaction={act} />
</Story>
