<script lang="ts">
	import { createComboboxController, Combobox, ComboboxChip, ComboboxChipRemove, ComboboxChips, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList, ComboboxValue } from '@ui-sdk/svelte/combobox';
	import Icon, { type IconName } from './Icon.svelte';
	import { addTags, cleanTag, suggestTags } from '$lib/tag-list';
	// Suggestions are drawn as a menu, whose styles live with it.
	import './ChoiceMenu.svelte';

	interface Props {
		label: string;
		/** The tags chosen, in order. */
		value?: string[];
		/** Tags to offer as they are typed, most used first. A typed tag is written the way one of these is when only case differs. */
		suggestions?: string[];
		/** Submits the tags with the form under this name, as one comma-separated value. */
		name?: string;
		id?: string;
		placeholder?: string;
		/** A mark before the chips, such as `hash`; stands in for the label. */
		icon?: IconName;
		limit?: number;
	}

	let { label, value = $bindable([]), suggestions = [], name, id, placeholder, icon, limit = 8 }: Props = $props();
	let query = $state('');
	const combobox = createComboboxController();

	const typed = $derived(cleanTag(query));
	const shown = $derived(suggestTags(suggestions, value, query, limit));
	// What was typed is offered as a new tag unless a suggestion is spelled the same.
	const fresh = $derived(typed && !shown.some((tag) => tag.toLowerCase() === typed.toLowerCase()) && !value.some((tag) => tag.toLowerCase() === typed.toLowerCase()) ? typed : '');

	function add(tags: string[]) {
		value = addTags(value, tags, suggestions);
	}

	// A comma ends a tag, typed or pasted, and so does leaving the field: text left in it is never lost.
	function onQueryChange(next: string, details: { reason: string; cancel: () => void }) {
		if (next.includes(',')) {
			details.cancel();
			const parts = next.split(',');
			const rest = parts.pop() ?? '';
			add(parts);
			query = rest.trimStart();
			combobox.setQuery(query);
			return;
		}
		// A space after a comma starts nothing.
		if (next && !next.trim()) {
			query = next;
			queueMicrotask(() => combobox.setQuery(''));
			return;
		}
		if (!next && typed && ['focus-out', 'outside-press', 'window-blur'].includes(details.reason)) add([typed]);
		query = next;
	}
</script>

<Combobox multiple autoHighlight filter={false} bind:value={() => value, (next) => (value = addTags([], next as string[], suggestions))} query={query} {onQueryChange} controller={combobox}>
	<div class="tags-field">
		<ComboboxLabel class="visually-hidden">{label}</ComboboxLabel>
		{#if icon}<span class="tags-field-icon" aria-hidden="true"><Icon name={icon} size={18} /></span>{/if}
		<ComboboxChips class="tags-field-chips">
			<ComboboxValue>
				{#snippet children(state)}
					{#each state.value as string[] as tag (tag)}
						<ComboboxChip class="tags-field-chip" value={tag}>
							{tag}
							<ComboboxChipRemove class="tags-field-remove" aria-label="Remove {tag}"><Icon name="close" size={12} /></ComboboxChipRemove>
						</ComboboxChip>
					{/each}
				{/snippet}
			</ComboboxValue>
			<ComboboxInput class="tags-field-input" {id} placeholder={value.length ? undefined : placeholder} autocomplete="off" autocapitalize="off" spellcheck={false} />
		</ComboboxChips>
		{#if name}<input type="hidden" {name} value={value.join(', ')} />{/if}
	</div>
	<ComboboxContent class="choice-menu tags-field-menu" align="start" sideOffset={4} collisionPadding={8}>
		<ComboboxList>
			{#each shown as tag (tag)}
				<ComboboxItem class="choice-menu-item" value={tag} label={tag}><Icon name="hash" size={14} />{tag}</ComboboxItem>
			{/each}
			{#if fresh}
				<ComboboxItem class="choice-menu-item" value={fresh} label={fresh}><Icon name="plus" size={14} />{fresh}</ComboboxItem>
			{/if}
		</ComboboxList>
	</ComboboxContent>
</Combobox>

<style>
	/* Drawn like the composer's other optional fields: a pill with its mark at the start. */
	.tags-field {
		--tags-field-row: calc(2.5rem - 2px - 2 * var(--space-1));
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		min-width: 0;
		padding: var(--space-1) var(--space-3);
		min-height: 2.5rem;
		box-sizing: border-box;
		border: 1px solid var(--border);
		/* A pill on one line, a rounded box once the chips wrap. */
		border-radius: 1.25rem;
		color: var(--text-muted);
		transition: border-color var(--duration) var(--ease);
	}

	.tags-field:focus-within {
		border-color: var(--border-strong);
		color: var(--text-primary);
	}

	.tags-field-icon {
		display: inline-flex;
		flex: none;
		align-items: center;
		height: var(--tags-field-row);
	}

	:global(.tags-field-chips) {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
		min-width: 0;
		min-height: var(--tags-field-row);
	}

	:global(.tags-field-chip) {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		padding: 0.15rem var(--space-1) 0.15rem var(--space-2);
		border-radius: var(--radius-full);
		background: var(--surface-1);
		color: var(--text-primary);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
		white-space: nowrap;
		max-width: 100%;
	}

	:global(.tags-field-chip[data-highlighted]),
	:global(.tags-field-chip:focus-visible) {
		background: var(--surface-3);
		outline: none;
	}

	:global(.tags-field-remove) {
		display: inline-flex;
		padding: 0.15rem;
		border: 0;
		border-radius: var(--radius-full);
		background: transparent;
		color: var(--text-secondary);
		cursor: pointer;
	}

	:global(.tags-field-remove:hover) {
		background: var(--surface-3);
		color: var(--text-primary);
	}

	:global(.tags-field-input) {
		flex: 1;
		min-width: 6rem;
		padding: var(--space-1) 0;
		border: 0;
		background: transparent;
		color: var(--text-primary);
		font: inherit;
		font-size: var(--fs-sm);
		outline: none;
	}

	:global(.tags-field-input::placeholder) {
		color: var(--text-muted);
		opacity: 1;
	}

	:global(.tags-field-menu) {
		max-height: min(var(--available-height), 20rem);
	}

	:global(.tags-field-menu .choice-menu-item) {
		gap: var(--space-2);
	}

	:global(.tags-field-menu .choice-menu-item :global(svg)) {
		flex: none;
		color: var(--text-muted);
	}

	/* Nothing to offer: no empty box under the field. */
	:global(.tags-field-menu:not(:has(.choice-menu-item))) {
		display: none;
	}
</style>
