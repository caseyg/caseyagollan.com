<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { Autocomplete, AutocompleteContent, AutocompleteInput, AutocompleteItem, AutocompleteList } from '@ui-sdk/svelte/autocomplete';
	import { useAsyncOptions } from '@ui-sdk/svelte/async-options';
	import { actorQuery, searchActors, type Actor } from '$lib/actor-search';
	import Avatar from './Avatar.svelte';
	// Drawn as a text field with a menu, whose styles live with those components.
	import './TextField.svelte';
	import './ChoiceMenu.svelte';

	interface Props {
		value?: string;
		name?: string;
		required?: boolean;
		readonly?: boolean;
		placeholder?: string;
		autocomplete?: HTMLInputAttributes['autocomplete'];
		class?: string;
		/** Offer accounts; off where only an email address is wanted. */
		suggest?: boolean;
		onchange?: () => void;
		/** Stand-in for Bluesky's account search, for stories and tests. */
		search?: (query: string, options: { signal: AbortSignal }) => Promise<Actor[]>;
	}

	let { value = $bindable(''), name, required, readonly = false, placeholder, autocomplete, class: className = '', suggest = true, onchange, search = searchActors }: Props = $props();

	const results = useAsyncOptions<Actor>((query, { signal }) => (query ? search(query, { signal }) : Promise.resolve([])), { debounce: 150 });
	// An @ typed inside the text makes it an email address: offers go at once, not after a search.
	const actors = $derived(suggest && actorQuery(value) ? results.state.items : []);
	let wanted = $state(false);
</script>

<!--
	A text field that takes a handle or anything else, offering AT Protocol accounts as they are typed.
	It sits in a `Field`, which labels it.
-->
<Autocomplete
	{name}
	{required}
	readOnly={readonly}
	filter={false}
	status={results.state.status}
	bind:value
	bind:open={() => wanted && actors.length > 0, (next) => (wanted = next)}
	onValueChange={(next) => {
		results.setQuery(suggest ? actorQuery(next) : '');
		onchange?.();
	}}
>
	<AutocompleteInput class="text-field-control {className}" type="text" inputmode="email" autocapitalize="none" spellcheck={false} {autocomplete} {placeholder} />
	<AutocompleteContent class="choice-menu handle-input-menu" align="start" sideOffset={4} collisionPadding={8}>
		<AutocompleteList>
			{#each actors as actor (actor.handle)}
				<AutocompleteItem class="choice-menu-item" value={actor.handle} label={actor.handle}>
					<Avatar src={actor.avatar} name={actor.name ?? actor.handle} size="sm" />
					<span class="actor">
						{#if actor.name}<span class="name">{actor.name}</span>{/if}
						<span class="handle" class:alone={!actor.name}>@{actor.handle}</span>
					</span>
				</AutocompleteItem>
			{/each}
		</AutocompleteList>
	</AutocompleteContent>
</Autocomplete>

<style>
	:global(.handle-input-menu) {
		box-sizing: border-box;
		width: max(var(--anchor-width, 0px), 16rem);
		max-width: calc(100vw - 1rem);
		max-height: min(var(--available-height), 20rem);
	}

	:global(.handle-input-menu .choice-menu-item) {
		gap: var(--space-2);
	}

	.actor {
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: var(--lh-snug);
	}

	.name,
	.handle {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.handle:not(.alone) {
		color: var(--text-secondary);
		font-size: var(--fs-xs);
	}
</style>
