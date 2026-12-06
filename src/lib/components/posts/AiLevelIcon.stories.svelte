<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import AiLevelIcon from './AiLevelIcon.svelte';
	import AttributionIcons from './AttributionIcons.svelte';
	import AiLabel from './AiLabel.svelte';
	import SignComposer from '$lib/storybook/SignComposer.svelte';
	import { Chip } from '$lib/components/ui';

	const { Story } = defineMeta({ title: 'Posts/AiLevelIcon', component: AiLevelIcon, tags: ['!autodocs'] });
	const levels = ['none', 'some', 'mostly', 'slop'] as const;
	const statements = ['AIA Eh v1.0', 'AIA Ph SeCe Hin R Claude Fable 5.2 v1.0', 'AIA HAb Nc Hin R v1.0', 'AIA PAI Nc Hin R GPT-6.2 v1.0', 'AIA EAI Nc Ain Nr v1.0'];
</script>

<!-- How much of a post is an AI's, in four steps. -->
<Story asChild name="Levels">
	<div style="display: grid; gap: var(--space-3); justify-items: start; font-size: var(--fs-lg)">
		{#each levels as level (level)}<AiLevelIcon {level} label />{/each}
	</div>
</Story>

<!-- The signs alone, at text size. -->
<Story asChild name="Signs">
	<div style="display: flex; gap: var(--space-3); font-size: var(--fs-lg)">
		{#each levels as level (level)}<AiLevelIcon {level} />{/each}
	</div>
</Story>

<!-- A post's label: the level, then the maker and model of each AI that wrote in it. -->
<Story asChild name="With provider and model">
	<div style="display: grid; gap: var(--space-3); justify-items: start">
		{#each [...statements, 'AIA Ph Nc Hin R Claude Fable 5.2, Gemini 4 Neon v1.0', 'AIA PAI Nc Hin R Mistral Large v1.0'] as statement (statement)}<AiLabel {statement} />{/each}
	</div>
</Story>

<!-- The other version: the sign stands apart, the name keeps its highlight. -->
<Story asChild name="Sign apart">
	<div style="display: grid; gap: var(--space-3); justify-items: start; font-size: var(--fs-lg)">
		{#each levels as level (level)}<AiLevelIcon {level} label="apart" />{/each}
	</div>
</Story>

<Story asChild name="Sign apart, with provider and model">
	<div style="display: grid; gap: var(--space-3); justify-items: start">
		{#each [...statements, 'AIA Ph Nc Hin R Claude Fable 5.2, Gemini 4 Neon v1.0', 'AIA PAI Nc Hin R Mistral Large v1.0'] as statement (statement)}<AiLabel {statement} look="apart" />{/each}
	</div>
</Story>

<!-- A third version, after the headers of classic safety signs: the name alone on its plate. -->
<Story asChild name="Sign headers">
	<div style="display: grid; gap: var(--space-3); justify-items: start; font-size: var(--fs-lg)">
		{#each levels as level (level)}<AiLevelIcon {level} label="header" />{/each}
	</div>
</Story>

<Story asChild name="Sign headers, with provider and model">
	<div style="display: grid; gap: var(--space-3); justify-items: start">
		{#each [...statements, 'AIA Ph Nc Hin R Claude Fable 5.2, Gemini 4 Neon v1.0', 'AIA PAI Nc Hin R Mistral Large v1.0'] as statement (statement)}<AiLabel {statement} look="header" />{/each}
	</div>
</Story>

<!-- The whole sign: the header, with the makers and models in its body beside it. -->
<Story asChild name="Signs, model beside">
	<div style="display: grid; gap: var(--space-3); justify-items: start">
		{#each [...statements, 'AIA Ph Nc Hin R Claude Fable 5.2, Gemini 4 Neon v1.0', 'AIA PAI Nc Hin R Mistral Large v1.0'] as statement (statement)}<AiLabel {statement} look="beside" />{/each}
	</div>
</Story>

<!-- The same with the body under the header, as the signs themselves are laid out. -->
<Story asChild name="Signs, model below">
	<div style="display: flex; flex-wrap: wrap; gap: var(--space-4); align-items: start">
		{#each [...statements, 'AIA Ph Nc Hin R Claude Fable 5.2, Gemini 4 Neon v1.0', 'AIA PAI Nc Hin R Mistral Large v1.0'] as statement (statement)}<AiLabel {statement} look="below" />{/each}
	</div>
</Story>

<!-- A bench for composing the signs by hand: words, colours, plate, layout; the settings to copy are under it. -->
<Story asChild name="Compose">
	<SignComposer />
</Story>

<!-- On a post the label comes first, the toolkit's statement after it. -->
<Story asChild name="On the chip">
	<div style="display: grid; gap: var(--space-3); justify-items: start">
		{#each statements as statement (statement)}<div style="display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3)"><AiLabel {statement} /><Chip><AttributionIcons {statement} level={false} /> {statement}</Chip></div>{/each}
	</div>
</Story>
