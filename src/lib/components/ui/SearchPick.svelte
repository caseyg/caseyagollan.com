<script module lang="ts">
	import type { IconName } from './Icon.svelte';

	export interface SearchPickItem {
		value: string;
		label: string;
		icon?: IconName;
		/** The heading it is listed under. */
		group?: string;
	}
</script>

<script lang="ts">
	import { Combobox, ComboboxContent, ComboboxGroup, ComboboxGroupLabel, ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList } from '@ui-sdk/svelte/combobox';
	import Icon from './Icon.svelte';
	// Results are drawn as a menu, whose styles live with it.
	import './ChoiceMenu.svelte';

	interface Props {
		label: string;
		/** Everything that can be found, in the order to list it; only matches for what is typed are shown. */
		items: SearchPickItem[];
		placeholder?: string;
		/** At most this many results, the closest first. */
		limit?: number;
		icon?: IconName;
		/** One was chosen; the field empties for the next search. */
		onpick?: (value: string) => void;
	}

	let { label, items, placeholder, limit = 30, icon = 'search', onpick }: Props = $props();
	let query = $state('');
	// Nothing stays chosen: each choice is handed on and the field is ready for the next.
	const none: string[] = [];

	// Every word typed must appear; titles that start with the text come first.
	const shown = $derived.by(() => {
		const words = query.toLowerCase().split(/\s+/).filter(Boolean);
		if (!words.length) return [];
		const found = items.filter((item) => words.every((word) => item.label.toLowerCase().includes(word)));
		const start = words.join(' ');
		return [...found.filter((item) => item.label.toLowerCase().startsWith(start)), ...found.filter((item) => !item.label.toLowerCase().startsWith(start))].slice(0, limit);
	});
	const groups = $derived.by(() => {
		const byName = new Map<string, SearchPickItem[]>();
		for (const item of shown) byName.set(item.group ?? '', [...(byName.get(item.group ?? '') ?? []), item]);
		return [...byName.entries()];
	});
</script>

<Combobox
	multiple
	filter={false}
	autoHighlight
	value={none}
	bind:query
	onValueChange={(next: string[]) => {
		const picked = next[next.length - 1];
		if (picked) onpick?.(picked);
	}}
>
	<div class="search-pick">
		<ComboboxLabel class="visually-hidden">{label}</ComboboxLabel>
		<span class="search-pick-icon" aria-hidden="true"><Icon name={icon} size={16} /></span>
		<ComboboxInput class="search-pick-input" placeholder={placeholder ?? label} autocomplete="off" autocapitalize="off" spellcheck={false} />
	</div>
	<ComboboxContent class="choice-menu search-pick-menu" align="start" sideOffset={4} collisionPadding={8}>
		<ComboboxList>
			{#each groups as [name, found] (name)}
				<ComboboxGroup>
					{#if name}<ComboboxGroupLabel class="choice-menu-group">{name}</ComboboxGroupLabel>{/if}
					{#each found as item (item.value)}
						<ComboboxItem class="choice-menu-item" value={item.value} label={item.label}>
							{#if item.icon}<Icon name={item.icon} size={14} />{/if}<span class="search-pick-label">{item.label}</span>
						</ComboboxItem>
					{/each}
				</ComboboxGroup>
			{/each}
		</ComboboxList>
	</ComboboxContent>
</Combobox>

<style>
	/* Drawn like the composer's tags field: a pill with its mark at the start. */
	.search-pick {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		min-height: 2.5rem;
		padding: 0 var(--space-3);
		box-sizing: border-box;
		border: 1px solid var(--border);
		border-radius: 1.25rem;
		color: var(--text-muted);
		transition: border-color var(--duration) var(--ease);
	}

	.search-pick:focus-within {
		border-color: var(--border-strong);
		color: var(--text-primary);
	}

	.search-pick-icon {
		display: inline-flex;
		flex: none;
	}

	:global(.search-pick-input) {
		flex: 1;
		min-width: 0;
		border: 0;
		background: transparent;
		color: var(--text-primary);
		font: inherit;
		outline: none;
	}

	:global(.search-pick-menu) {
		max-height: min(var(--available-height), 22rem);
		overflow-y: auto;
		min-width: min(28rem, 90vw);
	}

	.search-pick-label {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
