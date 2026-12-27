<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import { acceptSuggestion, cleanMember, dismissSuggestion, joinIdentities, mergeMembers, personIndex, removeMember, removePerson, renamePerson, suggestionDiff, suggestMerges, type Identity, type PeopleMap, type Suggestion, type SuggestionReason } from '$lib/people';
	import BetweenAction from '../ui/BetweenAction.svelte';
	import Button from '../ui/Button.svelte';
	import Checkbox from '../ui/Checkbox.svelte';
	import Count from '../ui/Count.svelte';
	import Heading from '../ui/Heading.svelte';
	import TextField from '../ui/TextField.svelte';
	import MemberField from './MemberField.svelte';
	import PersonCard, { type CardMember } from './PersonCard.svelte';

	interface Props {
		/** Every account and site the posts answer, most posts first. */
		identities: Identity[];
		/** More to offer as a field is typed in: who the owner follows, and the sites the posts link to. */
		more?: Identity[];
		/** The people as grouped. Supports bind:value; nothing is saved here. */
		value: PeopleMap;
	}

	let { identities, more = [], value = $bindable() }: Props = $props();

	const SHOWN = 6;
	const LISTED = 40;
	const SHARED: Record<SuggestionReason, string> = { handle: 'Same handle', name: 'Same name', domain: 'Same domain', profile: 'In their profile' };

	const everyone = $derived(joinIdentities(identities, more));
	const known = $derived(new Map(everyone.map((identity) => [identity.id, identity])));
	const index = $derived(personIndex(value));
	const card = (id: string): CardMember => ({ id, label: known.get(id)?.label ?? id, count: known.get(id)?.count, href: known.get(id)?.href });

	/* Suggested merges, each shown as a diff against the people as grouped. A name typed over a suggestion, and members taken off it, are kept by its key until it is accepted or turned down. */
	const suggestions = $derived(suggestMerges(everyone, value));
	let allSuggestions = $state(false);
	let names = $state<Record<string, string>>({});
	let left = $state<Record<string, string[]>>({});
	const shown = $derived(allSuggestions ? suggestions : suggestions.slice(0, SHOWN));
	const edits = ({ key }: Suggestion) => ({ name: names[key], out: left[key] });

	/** Accepts one or many as a single change, so they are saved together. */
	function accept(accepted: Suggestion[]) {
		value = accepted.reduce((map, suggestion) => acceptSuggestion(map, suggestion, edits(suggestion)), value);
		for (const { key } of accepted) {
			delete names[key];
			delete left[key];
		}
	}

	function toggle({ key }: Suggestion, id: string) {
		const out = left[key] ?? [];
		left[key] = out.includes(id) ? out.filter((member) => member !== id) : [...out, id];
	}

	/* People, most posts first, as they stood when the page opened: a card stays put while it is renamed. */
	const total = (members: string[]) => members.reduce((sum, member) => sum + (known.get(member)?.count ?? 0), 0);
	const people = $derived(value.people.toSorted((a, b) => total(b.members) - total(a.members) || a.id.localeCompare(b.id)));
	const loose = $derived(identities.filter((identity) => !index.has(identity.id)));
	const options = $derived(everyone.filter((identity) => !index.has(identity.id)));

	/** A handle or address typed at the top starts a person of its own, named as the account is. */
	function start(member: string) {
		if (index.has(member)) return false;
		value = mergeMembers(value, [member], known.get(member)?.name ?? known.get(member)?.label ?? member);
	}

	/* Everyone not in a group: found by typing, ticked, and grouped. */
	let query = $state('');
	let allLoose = $state(false);
	const picked = new SvelteSet<string>();
	const found = $derived.by(() => {
		const words = query.trim().toLowerCase();
		// Typing also finds accounts only followed and sites only linked to.
		const list = words ? options.filter((identity) => identity.id.includes(words) || identity.name?.toLowerCase().includes(words)) : loose;
		// A handle or domain typed in full that no post answers yet can still be someone's.
		const typed = cleanMember(words);
		return typed && !known.has(typed) && !index.has(typed) ? [{ id: typed, label: typed, count: 0 }, ...list] : list;
	});

	function group() {
		const members = [...picked];
		const named = members.map((member) => known.get(member)?.name).find(Boolean);
		value = mergeMembers(value, members, named ?? known.get(members[0])?.label ?? members[0]);
		picked.clear();
		query = '';
	}
</script>

<!--
	Groups the accounts and sites the posts answer into people. A field at the top takes any handle
	or address and starts a person with it. Likely merges come next, each drawn
	as a diff of what accepting it does, with a way between them to accept all those above at once; then the people as grouped, renamed and added to in place; then everyone else, to find
	and group by hand. It changes `value` only: the page around it saves.
-->
<div class="people-editor">
	<MemberField label="Add a handle or URL" button="Add" onadd={start} known={options} />
	{#if suggestions.length}
		<section aria-labelledby="people-suggested">
			<Heading id="people-suggested" size="section">Suggested <Count value={suggestions.length} /></Heading>
			<div class="cards suggested">
				{#each shown as suggestion, at (suggestion.key)}
					{@const diff = suggestionDiff(value, suggestion, edits(suggestion))}
					<!-- An addition can be left out while the suggestion still has something to do: one more account for a person, two for a new one. -->
					{@const enough = diff.members.filter(({ change }) => change === 'added').length > (suggestion.person ? 1 : 2)}
					<PersonCard
						was={diff.was}
						nameChange={diff.nameChange}
						bind:name={() => diff.name, (name) => (names[suggestion.key] = name)}
						members={diff.members.map(({ id, change }) => ({ ...card(id), change, fixed: change === 'added' && !enough }))}
						onremove={(id) => toggle(suggestion, id)}
						note={suggestion.reasons.map((reason) => SHARED[reason]).join(', ')}
					>
						{#snippet actions()}
							<Button variant="icon" size="sm" icon="close" label="Not the same person" onclick={() => (value = dismissSuggestion(value, suggestion.key))} />
							<Button size="sm" onclick={() => accept([suggestion])}>Accept</Button>
						{/snippet}
					</PersonCard>
					<BetweenAction onclick={() => accept(shown.slice(0, at + 1))}>Accept all suggestions above</BetweenAction>
				{/each}
			</div>
			{#if suggestions.length > SHOWN}
				<Button variant="quiet" size="sm" pressed={allSuggestions} onclick={() => (allSuggestions = !allSuggestions)}>{allSuggestions ? 'Show fewer' : `Show all ${suggestions.length}`}</Button>
			{/if}
		</section>
	{/if}

	{#if people.length}
		<section aria-labelledby="people-grouped">
			<Heading id="people-grouped" size="section">People <Count value={people.length} /></Heading>
			<div class="cards">
				{#each people as person (person.id)}
					<PersonCard
						bind:name={() => person.name, (name) => (value = renamePerson(value, person.id, name))}
						members={person.members.map(card)}
						onremove={(id) => (value = removeMember(value, id))}
						onadd={(member) => void (value = mergeMembers(value, [member], person.name, person.id))}
						{options}
					>
						{#snippet actions()}
							<Button variant="icon" size="sm" icon="ungroup" label="Ungroup {person.name}" onclick={() => (value = removePerson(value, person.id))} />
						{/snippet}
					</PersonCard>
				{/each}
			</div>
		</section>
	{/if}

	<section aria-labelledby="people-loose">
		<Heading id="people-loose" size="section">Accounts and sites <Count value={loose.length} /></Heading>
		<div class="find">
			<TextField label="Find an account or domain" hideLabel bind:value={query} placeholder="Find an account or domain" autocomplete="off" autocapitalize="off" spellcheck="false" type="search" />
			<Button size="sm" disabled={!picked.size} onclick={group}>Group{picked.size ? ` ${picked.size}` : ''}</Button>
		</div>
		<ul class="loose">
			{#each allLoose || query.trim() ? found.slice(0, 400) : found.slice(0, LISTED) as identity (identity.id)}
				<li>
					<Checkbox checked={picked.has(identity.id)} onCheckedChange={(checked) => (checked ? picked.add(identity.id) : picked.delete(identity.id))}>
						<span class="who">{identity.label}</span>
						{#if identity.name}<span class="called">{identity.name}</span>{/if}
					</Checkbox>
					{#if identity.count}<span class="count">{identity.count.toLocaleString('en-US')}</span>{/if}
				</li>
			{/each}
		</ul>
		{#if !query.trim() && found.length > LISTED}
			<Button variant="quiet" size="sm" pressed={allLoose} onclick={() => (allLoose = !allLoose)}>{allLoose ? 'Show fewer' : `Show all ${found.length}`}</Button>
		{/if}
	</section>
</div>

<style>
	.people-editor {
		display: grid;
		gap: var(--space-7);
	}

	section {
		display: grid;
		gap: var(--space-3);
		justify-items: start;
		min-width: 0;
	}

	.cards {
		display: grid;
		gap: var(--space-2);
		width: 100%;
	}

	/* The room between suggestions is `BetweenAction`'s; the cards it would accept are outlined while it shows. */
	.suggested {
		gap: 0;
	}

	.suggested > :global(.person-card:has(~ .between:is(:hover, :focus-within))) {
		border-color: var(--text-primary);
	}

	.find {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
	}

	.find > :global(:first-child) {
		flex: 1;
		min-width: 0;
	}

	.loose {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
		gap: var(--space-1) var(--space-5);
		width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--fs-sm);
	}

	.loose li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-width: 0;
	}

	.who {
		color: var(--text-primary);
	}

	.called {
		margin-inline-start: var(--space-2);
		color: var(--text-muted);
	}

	.count {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}
</style>
