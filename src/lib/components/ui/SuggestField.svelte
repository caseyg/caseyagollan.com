<script module lang="ts">
	export interface SuggestGroup {
		/** Heading over the group's suggestions. */
		name: string;
		items: string[];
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
		return groups.map((group) => ({ name: group.name, items: group.items.filter((item) => !seen.has(item) && seen.add(item)) })).filter((group) => group.items.length);
	});
</script>

<Autocomplete bind:value openOnFocus>
	<div class="text-field suggest-field {bare ? 'text-field--bare' : ''}">
		<AutocompleteLabel class={hideLabel || bare ? 'visually-hidden' : 'text-field-label'}>{label}</AutocompleteLabel>
		<AutocompleteInput class="text-field-control" {name} {placeholder} autocomplete="off" autocapitalize="off" spellcheck={false} />
	</div>
	<AutocompleteContent class="choice-menu suggest-field-menu" align={bare ? 'end' : 'start'} sideOffset={4} collisionPadding={8}>
		<AutocompleteList>
			{#each shown as group (group.name)}
				<AutocompleteGroup>
					<AutocompleteGroupLabel class="choice-menu-group">{group.name}</AutocompleteGroupLabel>
					{#each group.items as item (item)}<AutocompleteItem class="choice-menu-item" value={item}>{item}</AutocompleteItem>{/each}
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

	/* Nothing matches what was typed: no empty box under the field. */
	:global(.suggest-field-menu:not(:has(.choice-menu-item:not([hidden])))) {
		display: none;
	}
</style>
