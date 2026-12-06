<script lang="ts">
	import { AI_LEVELS, aiLabel, type AiLevel } from '$lib/authorship';
	import { AI_SIGNS, SIGN_COLORS, type Sign, type SignColor, type SignShape } from '$lib/ai-signs';
	import { Button, ChoiceMenu, Row, RowList, SegmentedPill, SignLabel, TextField } from '$lib/components/ui';
	import ModelField from '$lib/components/ModelField.svelte';
	import ModelMark from '$lib/components/ModelMark.svelte';

	/**
	 * A bench for composing the AI signs by hand: pick a step, then set its words, the colours
	 * of its frame, plate, letters and body, the plate's shape, and where the model goes. All
	 * four are drawn as they change, and the settings under them are what `AI_SIGNS` takes.
	 */
	const levels = Object.keys(AI_LEVELS) as AiLevel[];
	let signs = $state<Record<AiLevel, Sign>>(structuredClone(AI_SIGNS));
	let level = $state<AiLevel>('none');
	let layout = $state<'header' | 'beside' | 'below'>('beside');
	let model = $state('Claude Fable 5.2');
	let copied = $state(false);

	const colors = (Object.keys(SIGN_COLORS) as SignColor[]).map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }));
	const shapes: { value: SignShape; label: string }[] = [{ value: 'plate', label: 'Square' }, { value: 'lozenge', label: 'Lozenge' }, { value: 'oval', label: 'Oval' }];
	const parts = [['frame', 'Frame'], ['plate', 'Plate'], ['letters', 'Letters'], ['body', 'Body']] as const;
	const settings = $derived(JSON.stringify({ layout, signs }, null, 2));

	async function copy() {
		await navigator.clipboard.writeText(settings);
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}
</script>

<div class="bench">
	<div class="signs" class:column={layout !== 'below'}>
		{#each levels as one (one)}
			{#if layout === 'header' || !model.trim()}
				<SignLabel sign={signs[one]} />
			{:else}
				<SignLabel sign={signs[one]} {layout}><span class="who"><ModelMark by={model} plain />{aiLabel(model)}</span></SignLabel>
			{/if}
		{/each}
	</div>

	<RowList label="Sign">
		<Row title="Step">{#snippet action()}<SegmentedPill segments={levels.map((value) => ({ value, label: AI_LEVELS[value].name }))} size="md" tone="quiet" label="Step" bind:value={level} />{/snippet}</Row>
		<Row title="Words" fill>{#snippet action()}<TextField label="Words" bare bind:value={signs[level].word} />{/snippet}</Row>
		<Row title="Plate shape">{#snippet action()}<SegmentedPill segments={shapes} size="md" tone="quiet" label="Plate shape" bind:value={signs[level].shape} />{/snippet}</Row>
		{#each parts as [part, title] (part)}
			<Row {title}>{#snippet action()}<ChoiceMenu label={title} text choices={colors} value={signs[level][part]} onchange={(value) => (signs[level][part] = value as SignColor)} />{/snippet}</Row>
		{/each}
	</RowList>

	<RowList label="All signs">
		<Row title="Model goes">{#snippet action()}<SegmentedPill segments={[{ value: 'header', label: 'Nowhere' }, { value: 'beside', label: 'Beside' }, { value: 'below', label: 'Below' }]} size="md" tone="quiet" label="Model goes" bind:value={layout} />{/snippet}</Row>
		<Row title="Model" fill>{#snippet action()}<ModelField bare bind:value={model} placeholder="None" />{/snippet}</Row>
	</RowList>

	<pre>{settings}</pre>
	<div><Button size="sm" onclick={copy}>{copied ? 'Copied' : 'Copy settings'}</Button></div>
</div>

<style>
	.bench {
		display: grid;
		gap: var(--space-5);
		max-width: 40rem;
	}

	.signs {
		display: flex;
		flex-wrap: wrap;
		align-items: start;
		gap: var(--space-3);
		min-height: 4rem;
		font-size: var(--fs-lg);
	}

	.signs.column {
		flex-direction: column;
	}

	.who {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
	}

	pre {
		margin: 0;
		font-size: var(--fs-xs);
		white-space: pre-wrap;
	}
</style>
