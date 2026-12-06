<script module lang="ts">
	export interface SuggestGroup {
		/** Heading over the group's suggestions. */
		name: string;
		items: string[];
		/** The group's mark as SVG markup, drawn before each of its suggestions. */
		icon?: string;
		/** The mark's colour (a CSS colour); the text's own when left out. */
		color?: string;
	}
</script>

<script lang="ts">
	import { Autocomplete, AutocompleteContent, AutocompleteGroup, AutocompleteGroupLabel, AutocompleteInput, AutocompleteItem, AutocompleteLabel, AutocompleteList } from '@ui-sdk/svelte/autocomplete';
	// The field is drawn as a TextField and its suggestions as a menu, whose styles live with them.
	import './TextField.svelte';
	import './ChoiceMenu.svelte';

	interface Props {
		label: string;
		/** The text. Anything typed is a value; a suggestion only fills it in. */
		value?: string;
		/** Suggestions under headings, narrowed as the text is typed. */
		groups: SuggestGroup[];
		name?: string;
		placeholder?: string;
		/** No box and no visible label, the text set against the end: a value typed into a `Row`, which names it. */
		bare?: boolean;
		hideLabel?: boolean;
	}

	let { label, value = $bindable(''), groups, name, placeholder, bare = false, hideLabel = false }: Props = $props();
	// A name two groups share is offered once, where it comes first.
	const shown = $derived.by(() => {
		const seen = new Set<string>();
		return groups.map((group) => ({ ...group, items: group.items.filter((item) => !seen.has(item) && seen.add(item)) })).filter((group) => group.items.length);
	});
	// The group the text names one of, whose mark and name then lead the field.
	const held = $derived(groups.find((group) => group.items.some((item) => item.toLowerCase() === value.trim().toLowerCase())));
	let lead = $state(0);
</script>

<Autocomplete bind:value openOnFocus>
	<div class="text-field suggest-field {bare ? 'text-field--bare' : ''}">
		<AutocompleteLabel class={hideLabel || bare ? 'visually-hidden' : 'text-field-label'}>{label}</AutocompleteLabel>
		<div class="suggest-field-box" data-lead={held ? '' : undefined} style:--suggest-lead="{lead}px">
			{#if held}
				<span class="suggest-field-lead" bind:clientWidth={lead}>
					{#if held.icon}<span class="suggest-field-icon" style:color={held.color} aria-hidden="true">{@html held.icon}</span>{/if}
					<span class="suggest-field-group">{held.name}</span>
				</span>
			{/if}
			<AutocompleteInput class="text-field-control" {name} {placeholder} autocomplete="off" autocapitalize="off" spellcheck={false} />
		</div>
	</div>
	<AutocompleteContent class="choice-menu suggest-field-menu" align={bare ? 'end' : 'start'} sideOffset={4} collisionPadding={8}>
		<AutocompleteList>
			{#each shown as group (group.name)}
				<AutocompleteGroup>
					<AutocompleteGroupLabel class="choice-menu-group">{group.name}</AutocompleteGroupLabel>
					{#each group.items as item (item)}<AutocompleteItem class="choice-menu-item suggest-field-item" value={item} label={item}>
							{#if group.icon}<span class="suggest-field-icon" style:color={group.color} aria-hidden="true">{@html group.icon}</span>{/if}
							<span class="suggest-field-text">{item}</span>
							<span class="suggest-field-group">{group.name}</span>
						</AutocompleteItem>{/each}
				</AutocompleteGroup>
			{/each}
		</AutocompleteList>
	</AutocompleteContent>
</Autocomplete>

<style>
	:global(.suggest-field) {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
	}

	:global(.suggest-field-menu) {
		max-height: min(var(--available-height), 20rem);
	}

	/* The mark and name of the group the text belongs to sit in the field, before the text. */
	:global(.suggest-field-box) {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
		min-width: 0;
	}

	:global(.suggest-field-lead) {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--space-2);
		pointer-events: none;
	}

	:global(.suggest-field:not(.text-field--bare) .suggest-field-lead) {
		position: absolute;
		inset-inline-start: 0.65rem;
	}

	:global(.suggest-field:not(.text-field--bare) .suggest-field-box[data-lead] .text-field-control) {
		padding-inline-start: calc(0.65rem + var(--suggest-lead) + var(--space-2));
	}

	/* In a row the text hugs the end, so the field is as wide as its text and the mark sits by it. */
	:global(.text-field--bare .suggest-field-box[data-lead] .text-field-control) {
		width: auto;
		field-sizing: content;
	}

	:global(.suggest-field-icon) {
		display: inline-flex;
		flex: none;
	}

	:global(.suggest-field-icon svg) {
		width: 1em;
		height: 1em;
		fill: currentColor;
	}

	:global(.suggest-field-text) {
		flex: 1;
		min-width: 0;
	}

	:global(.suggest-field-group) {
		flex: none;
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}

	/* Nothing matches what was typed: no empty box under the field. */
	:global(.suggest-field-menu:not(:has(.choice-menu-item:not([hidden])))) {
		display: none;
	}
</style>
