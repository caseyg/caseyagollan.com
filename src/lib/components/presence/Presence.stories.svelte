<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';

	const { Story } = defineMeta({ title: 'Tables/People here', tags: ['!autodocs'] });
</script>

<script lang="ts">
	import { VISITOR_COLORS } from '$lib/presence';
	import PresenceButton from './PresenceButton.svelte';
	import PresencePeople from './PresencePeople.svelte';
</script>

<!-- The others on a table stand beside the count, each a dot to press to follow their view; the third is being followed. -->
<Story name="People to follow">
	<div class="stack">
		<PresencePeople people={[{ id: 'a', color: VISITOR_COLORS[0], following: false }]} />
		<PresencePeople people={VISITOR_COLORS.slice(0, 4).map((color, index) => ({ id: color, color, following: index === 2 }))} />
		<PresenceButton others={3} people={VISITOR_COLORS.slice(3, 6).map((color, index) => ({ id: color, color, following: index === 0 }))} />
		<PresenceButton others={9} people={VISITOR_COLORS.map((color) => ({ id: color, color, following: false }))} />
	</div>
</Story>

<Story name="On a table">
	<div class="room">
		<PresenceButton others={2} corner="top-right" people={[{ id: 'a', color: VISITOR_COLORS[1], following: true }, { id: 'b', color: VISITOR_COLORS[4], following: false }]} />
	</div>
</Story>

<Story name="Count">
	<div class="stack">
		<PresenceButton others={1} />
		<PresenceButton others={12} />
	</div>
</Story>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		align-items: flex-start;
	}

	.room {
		min-height: 100vh;
		font-size: var(--fs-base);
	}
</style>
