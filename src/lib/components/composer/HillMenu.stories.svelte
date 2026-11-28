<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import HillMenu from './HillMenu.svelte';
	import ComposerBar from './ComposerBar.svelte';
	import Button from '../ui/Button.svelte';

	const openIt = async ({ canvasElement }: { canvasElement: HTMLElement }) => canvasElement.querySelector<HTMLElement>('.popover-trigger')?.click();
	const { Story } = defineMeta({ title: 'Composer/HillMenu', component: HillMenu, tags: ['!autodocs'], parameters: { docs: { story: { height: '460px' } } }, args: { demo: true } });
</script>

<!-- The hill icon in the composer's and the post editor's bar opens the drafts hill chart: drag, open, right-click, reorder and hide, as on /posts. -->
{#snippet bar(args: import('svelte').ComponentProps<typeof HillMenu>)}
	<ComposerBar>
		<Button variant="icon" icon="close" label="Close" />
		{#snippet actions()}
			<HillMenu {...args} />
			<Button variant="quiet">Save draft</Button>
			<Button variant="primary">Publish</Button>
		{/snippet}
	</ComposerBar>
{/snippet}

<Story name="Closed" template={bar} />
<!-- The draft being written is marked on the chart and in the list. -->
<Story name="Open" args={{ currentKey: 'c:demo-2' }} template={bar} play={openIt} />
