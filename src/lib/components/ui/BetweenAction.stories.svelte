<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import BetweenAction from './BetweenAction.svelte';

	const { Story } = defineMeta({ title: 'Primitives/BetweenAction', component: BetweenAction, tags: ['!autodocs'] });
	const names = ['One', 'Two', 'Three'];
	let pressed = $state('');
</script>

<!-- Point at the room under an item, or tab to it: a button for everything above. On touch it always shows. -->
<Story name="Between items" asChild>
	<div style="max-width: 30rem">
		{#each names as name, at (name)}
			<div style="padding: var(--space-3); border: 1px solid var(--border); border-radius: var(--radius-md)">{name}</div>
			<BetweenAction onclick={() => (pressed = names.slice(0, at + 1).join(', '))}>Accept all above</BetweenAction>
		{/each}
		<output>{pressed}</output>
	</div>
</Story>
