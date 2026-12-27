<script lang="ts">
	import { tick } from 'svelte';
	import { untrack } from 'svelte';
	import { Button, CheckboxGroup, ChoiceMenu, Popover, Row, RowList, SegmentedPill, Switch, TextField, ToggleChip } from '$lib/components/ui';
	import { ATTRIBUTION_CHOICES, attributionParts, attributionStatement, type AttributionParts } from '$lib/authorship';
	import ModelField from '$lib/components/ModelField.svelte';
	import AiLabel from '$lib/components/posts/AiLabel.svelte';
	import { POST_FORMATS } from '$lib/posting-settings';

	interface Props {
		/** `text`, `markdown` or `html`; leave out for a post with no words of its own. Sent as `format`. */
		format?: string;
		/** Whether Markdown is edited as its source. Leave out where there is no rich editor to turn off. */
		source?: boolean;
		/** A review's headline, sent as `name`. Leave out for other posts. */
		headline?: string;
		/** The last part of the post's address, sent as `slug`. Leave out where the address is set elsewhere. */
		slug?: string;
		/** The slug the post gets while `slug` is empty, made from its title or first words. Shown in the field until one is typed. */
		suggestedSlug?: string;
		/** The date the post carries, as a `datetime-local` value; empty is the moment it is published. Sent as `published`. */
		published?: string;
		/** The zone the date is read in, for the time a date starts from. */
		timeZone?: string;
		/**
		 * The post's AI Attribution statement (aiattribution.github.io), such as "AIA Ph Ce Hin R Claude v1.0";
		 * empty leaves it to the post's marks. Sent as `ai-attribution`. Leave out to hide the rows.
		 */
		attribution?: string;
		/**
		 * Whether visitors may scrub through the post's versions on its page. Sent as
		 * `version-history` (`true` or `false`). Leave out to hide the row.
		 */
		history?: boolean;
		/** The post's words, whose `<ai>` marks an unwritten statement is worked out from. */
		text?: string;
		/**
		 * Set to float the options over the page, shown while true, beside the button that carries
		 * `trigger`. Their fields are sent with the form either way. Leave out to lay them out in place.
		 */
		open?: boolean;
	}

	let { format = $bindable(), source = $bindable(), headline = $bindable(), slug = $bindable(), suggestedSlug = '', published = $bindable(), timeZone, attribution = $bindable(), history = $bindable(), text = '', open = $bindable() }: Props = $props();

	const ID = $props.id();

	/*
	 * For the button the floating options open from, spread onto it. A press outside closes them,
	 * the button included, so a press that has just closed them doesn't open them again.
	 */
	let anchor = $state<HTMLElement | null>(null);
	let closedAt = -Infinity;
	let closedByPress = false;
	$effect(() => { if (open === false) closedAt = performance.now(); });
	export const trigger = {
		onpointerdown: () => { closedByPress = !open && performance.now() - closedAt < 100; },
		onclick: (event: MouseEvent) => {
			// As wide as the toolbar the button sits in, and lined up with it.
			const button = event.currentTarget as HTMLElement;
			anchor = button.closest<HTMLElement>('[role="toolbar"]') ?? button;
			if (!closedByPress) open = !open;
			closedByPress = false;
		}
	};

	/*
	 * The statement's parts, as the toolkit's form has them, asked one at a time: how much is an
	 * AI's, then what it contributed, then who began that, then whether it was read, then the model.
	 * Each row appears once the one before it has an answer; "Entirely human" asks nothing more.
	 */
	const AUTO = 'auto';
	const NONE: AttributionParts = { contributions: [], initiatives: [] };
	const parts = $derived<AttributionParts>(attributionParts(attribution) ?? NONE);
	// The model as typed, so a space isn't tidied away mid-word.
	let model = $state(untrack(() => parts.model ?? ''));
	function stated(patch: Partial<AttributionParts>) {
		const next = { ...parts, model, ...patch };
		// An answer taken back takes the answers after it with it.
		if (!next.proportion || next.proportion === 'Eh') Object.assign(next, { contributions: [] });
		if (!next.contributions.length) Object.assign(next, { initiatives: [] });
		if (!next.initiatives.length) next.review = undefined;
		if (!next.review) next.model = model = '';
		attribution = attributionStatement(next);
	}
	/** What the marks state, shown while nothing is written over it. */
	const marked = $derived(/<ai[\s>]/.test(text));
	let marks = $state('');
	$effect(() => {
		if (!marked) { marks = ''; return; }
		if (open === false || attribution) return;
		const content = text;
		let stale = false;
		void import('$lib/post-ai').then(({ postAiStatement }) => {
			if (!stale) marks = postAiStatement({ content, contentFormat: format === 'html' ? 'html' : 'markdown' }) ?? '';
		});
		return () => { stale = true; };
	});
	const proportions = $derived([{ value: AUTO, label: marked ? 'From the marks' : 'None' }, ...ATTRIBUTION_CHOICES.proportion.map(([value, label]) => ({ value, label }))]);

	/** This minute in the site's zone, as a `datetime-local` value. */
	function now(): string {
		const parts = Object.fromEntries(
			new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
				.formatToParts(new Date()).map((part) => [part.type, part.value])
		);
		return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
	}

	// The date stays the word Now until another is wanted.
	async function setDate() {
		published = now();
		await tick();
		const field = document.getElementById(`${ID}-published`) as HTMLInputElement | null;
		field?.focus();
		try { field?.showPicker?.(); } catch { /* The field is there to type in. */ }
	}
</script>

<!-- The post's AI label, as the post will show it. -->
{#snippet aiLabel()}<span class="ai-label"><AiLabel statement={attribution || marks} look="beside" /></span>{/snippet}

<!-- What sits behind the composer's sliders button: one row for each thing, its control at the end. -->
{#snippet options()}
	<div class="post-options" class:floating={open !== undefined}>
		<RowList label="Post options" flush>
			{#if format !== undefined}
				<Row title="Format">
					{#snippet action()}
						<SegmentedPill segments={POST_FORMATS.map(({ value, label }) => ({ value, label }))} size="md" tone="quiet" label="Format" bind:value={format} />
						<input type="hidden" name="format" value={format} />
					{/snippet}
				</Row>
				{#if source !== undefined && format === 'markdown'}
					<Row title="Markdown source">{#snippet action()}<Switch bind:checked={source} aria-label="Markdown source" />{/snippet}</Row>
				{/if}
			{/if}
			{#if headline !== undefined}
				<Row title="Headline" fill>{#snippet action()}<TextField bare label="Headline" name="name" bind:value={headline} placeholder="None" autocomplete="off" />{/snippet}</Row>
			{/if}
			{#if slug !== undefined}
				<Row title="Slug" fill>{#snippet action()}<TextField bare label="Slug" bind:value={() => slug || suggestedSlug, next => { slug = next === suggestedSlug ? '' : next; }} placeholder="From the title" autocomplete="off" autocapitalize="off" spellcheck="false" /><input type="hidden" name="slug" value={slug} />{/snippet}</Row>
			{/if}
			{#if published !== undefined}
				<Row title="Published">
					{#snippet action()}
						{#if published}
							<span class="date">
								<TextField bare label="Published" id="{ID}-published" name="published" type="datetime-local" bind:value={published} />
								<Button variant="icon" size="sm" icon="close" label="Publish now" onclick={() => { published = ''; }} />
							</span>
						{:else}
							<Button size="sm" onclick={setDate}>Now</Button>
						{/if}
					{/snippet}
				</Row>
			{/if}
			{#if history !== undefined}
				<Row title="Version history">
					{#snippet action()}
						<Switch bind:checked={history} aria-label="Version history" />
						<input type="hidden" name="version-history" value={history ? 'true' : 'false'} />
					{/snippet}
				</Row>
			{/if}
			{#if attribution !== undefined}
				<Row title="AI attribution" below={(parts.proportion && attribution) || (!attribution && marks) ? aiLabel : undefined}>
					{#snippet action()}
						<ChoiceMenu label="How much of this an AI made" text choices={proportions} value={parts.proportion ?? AUTO} onchange={(value) => stated({ proportion: value === AUTO ? undefined : value })} />
						<input type="hidden" name="ai-attribution" value={attribution} />
					{/snippet}
				</Row>
				{#if parts.proportion && parts.proportion !== 'Eh'}
					<Row title="AI contributions">
						{#snippet action()}
							<CheckboxGroup layout="row" label="AI contributions" bind:value={() => parts.contributions, (contributions) => stated({ contributions })}>
								{#each ATTRIBUTION_CHOICES.contributions as [value, label] (value)}<ToggleChip {value}>{label}</ToggleChip>{/each}
							</CheckboxGroup>
						{/snippet}
					</Row>
					{#if parts.contributions.length}
						<Row title="Initiated by">
							{#snippet action()}
								<CheckboxGroup layout="row" label="Initiated by" bind:value={() => parts.initiatives, (initiatives) => stated({ initiatives })}>
									<ToggleChip value="Hin">Me</ToggleChip>
									<ToggleChip value="Ain">The AI</ToggleChip>
								</CheckboxGroup>
							{/snippet}
						</Row>
						{#if parts.initiatives.length}
							<Row title="Reviewed">
								{#snippet action()}
									<SegmentedPill segments={[{ value: 'R', label: 'Yes' }, { value: 'Nr', label: 'No' }]} size="md" tone="quiet" label="Reviewed" value={parts.review ?? ''} onValueChange={(review) => stated({ review })} />
								{/snippet}
							</Row>
							{#if parts.review}
								<Row title="Model" fill>{#snippet action()}<ModelField bare bind:value={() => model, (value) => { model = value; stated({ model: value }); }} placeholder="None" />{/snippet}</Row>
							{/if}
						{/if}
					{/if}
				{/if}
			{/if}
		</RowList>
	</div>
{/snippet}

{#if open === undefined}
	{@render options()}
{:else}
	<Popover label="Post options" {anchor} bind:open side="top" keepMounted panelClass="post-options-panel">{@render options()}</Popover>
{/if}

<style>
	.post-options {
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		font-size: var(--fs-sm);
	}

	.post-options.floating {
		border: 0;
	}

	:global(.post-options-panel) {
		width: max(var(--anchor-width), min(20rem, calc(100vw - 2 * var(--space-2))));
	}

	/* Every row is as tall as the tallest control, whatever it holds. */
	.post-options :global(.row-body) {
		min-height: 2.75rem;
		box-sizing: border-box;
		padding-block: var(--space-2);
	}

	.post-options :global(.row-title) {
		color: var(--text-secondary);
		font-weight: var(--fw-regular);
		white-space: nowrap;
	}

	/* The label as the post shows it. */
	.ai-label {
		display: block;
		color: var(--text-primary);
		font-size: var(--fs-sm);
	}

	/* A menu's chevron, not its hover ground, lines up with the controls above. */
	.post-options :global(.choice-menu-text) {
		position: relative;
		inset-inline-end: calc(-1 * var(--space-2));
	}

	/* Chips that go under their title keep to the end of the row. */
	.post-options :global(.checkbox-group--row) {
		justify-content: flex-end;
	}

	.date {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		/* The round button's mark, not its edge, lines up with the controls above. */
		margin-inline-end: calc(-1 * var(--space-1));
	}
</style>
