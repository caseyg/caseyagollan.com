<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import FactCard from './FactCard.svelte';
	import DateBadge from './DateBadge.svelte';
	import { when } from '$lib/post-facts';
	const { Story } = defineMeta({ title: 'Posts/FactCard', component: FactCard });
	const day = when('2026-12-16T13:00:00-06:00')!;
</script>

<!-- The shape every post type's details share: a mark, a kicker, a title and lines. -->
<Story name="With an icon">
	<FactCard icon="book">
		{#snippet kicker()}Finished reading{/snippet}
		{#snippet title()}Piranesi{/snippet}
		<p class="fact-line">by Susanna Clarke</p>
	</FactCard>
</Story>
<Story name="With a calendar page">
	<FactCard>
		{#snippet badge()}<DateBadge when={day} />{/snippet}
		{#snippet title()}Wed, Dec 16, 2026 · 1:00 PM UTC−6{/snippet}
		<p class="fact-line">Online</p>
	</FactCard>
</Story>
<Story name="Title only">
	<FactCard icon="food">
		{#snippet title()}Tomato toast{/snippet}
	</FactCard>
</Story>
