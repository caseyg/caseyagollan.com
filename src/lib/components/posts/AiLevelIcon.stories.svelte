<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import AiLevelIcon from './AiLevelIcon.svelte';
	import AttributionIcons from './AttributionIcons.svelte';
	import { Chip } from '$lib/components/ui';

	const { Story } = defineMeta({ title: 'Posts/AiLevelIcon', component: AiLevelIcon, tags: ['!autodocs'] });
	const levels = ['none', 'some', 'mostly', 'slop'] as const;
	const statements = ['AIA Eh v1.0', 'AIA Ph SeCe Hin R Claude Fable 5.2 v1.0', 'AIA HAb Nc Hin R v1.0', 'AIA PAI Nc Hin R GPT-6.2 v1.0', 'AIA EAI Nc Ain Nr v1.0'];
</script>

<!-- How much of a post is an AI's, in four steps. -->
<Story asChild name="Levels">
	<div style="display: grid; gap: var(--space-3); font-size: var(--fs-lg)">
		{#each levels as level (level)}<AiLevelIcon {level} label />{/each}
	</div>
</Story>

<!-- The sign leads a post's attribution chip, the toolkit's statement after it. -->
<Story asChild name="On the chip">
	<div style="display: grid; gap: var(--space-3); justify-items: start">
		{#each statements as statement (statement)}<Chip><AttributionIcons {statement} /> {statement}</Chip>{/each}
	</div>
</Story>
