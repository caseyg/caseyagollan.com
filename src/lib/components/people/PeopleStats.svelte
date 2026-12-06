<script lang="ts">
	import { BarChart, BarList, Button, Heading, StatTable } from '$lib/components/ui';
	import { EMPTY_PEOPLE, mergeMembers, renamePerson, type Identity, type PeopleMap } from '$lib/people';
	import { peopleStats } from '$lib/people-stats';
	import type { ActivityRow, StatsData } from '$lib/post-stats';
	import ActivityTable from '../posts/ActivityTable.svelte';
	import PersonRowEdit from './PersonRowEdit.svelte';

	interface Props {
		/** One small entry per public post; every figure is worked out from these. */
		data: StatsData;
		/** Accounts and sites grouped into people: each group counts as one. */
		people?: PeopleMap;
		/** The day the spans of time are counted back from. */
		now?: Date;
		/** Where the owner groups people. Leave out for visitors. */
		editHref?: string;
		/** Given, each row of People gets a pencil to name the person and a plus to add an account to them; called with the groups as changed. */
		onchange?: (people: PeopleMap) => void;
		/** Accounts and sites the plus offers as it is typed in. */
		known?: Identity[];
	}

	let { data, people = EMPTY_PEOPLE, now = new Date(), editHref, onchange, known = [] }: Props = $props();

	const TOP = 10;
	const LISTED = 40;
	const stats = $derived(peopleStats(data, people, now));

	/** The row being changed in place, and how. */
	let editing = $state<{ id: string; mode: 'rename' | 'add' } | undefined>();
	const personOf = (row: ActivityRow) => (row.id?.startsWith('person:') ? row.id.slice(7) : undefined);

	/** A person takes the name; an account standing alone becomes a person of that name. */
	function rename(row: ActivityRow, name: string) {
		const person = personOf(row);
		onchange?.(person ? renamePerson(people, person, name) : mergeMembers(people, [row.id!], name));
	}

	/** The account joins the person; added to an account standing alone, the two become a person named as the first is. */
	function add(row: ActivityRow, member: string) {
		const person = personOf(row);
		if (member === row.id || (person && people.people.find(({ id }) => id === person)?.members.includes(member))) return false;
		onchange?.(person ? mergeMembers(people, [member], '', person) : mergeMembers(people, [row.id!, member], data.names?.[row.label] ?? row.label));
	}
</script>

<!--
	Whose posts the posts answer, as numbers: figures over three spans of time, months as bars,
	everyone as a table (a person of several accounts is one row that opens to them), where they
	are, and who is liked, reposted and replied to most.
-->
<div class="people-stats">
	<div class="lead">
		<section aria-labelledby="people-figures">
			<Heading id="people-figures">Stats</Heading>
			<StatTable label="People" columns={stats.columns} rows={stats.rows} />
		</section>
		<section aria-labelledby="people-charts">
			<Heading id="people-charts">Charts</Heading>
			<div class="charts">
				<BarChart title="People a month" buckets={stats.peopleMonths} />
				<BarChart title="Posts answering or linking them a month" series={stats.series} buckets={stats.months} />
			</div>
		</section>
	</div>
	<section aria-labelledby="people-everyone">
		<div class="titled">
			<Heading id="people-everyone">People</Heading>
			{#if editHref}<Button size="sm" icon="pencil" href={editHref}>Edit</Button>{/if}
		</div>
		{#if onchange}
			<ActivityTable label="Person" rows={stats.people} limit={LISTED} external editing={editing?.id}>
				{#snippet tools(row)}
					{#if row.id}
						<Button variant="icon" size="sm" icon="pencil" label="Rename {row.label}" onclick={() => (editing = { id: row.id!, mode: 'rename' })} />
						<Button variant="icon" size="sm" icon="plus" label="Add a handle or URL to {row.label}" onclick={() => (editing = { id: row.id!, mode: 'add' })} />
					{/if}
				{/snippet}
				{#snippet editor(row)}
					<PersonRowEdit mode={editing!.mode} name={row.label} {known} onrename={(name) => rename(row, name)} onadd={(member) => add(row, member)} onclose={() => (editing = undefined)} />
				{/snippet}
			</ActivityTable>
		{:else}
			<ActivityTable label="Person" rows={stats.people} limit={LISTED} external />
		{/if}
	</section>
	<div class="tables">
		{#if stats.places.length}
			<section aria-labelledby="people-places">
				<Heading id="people-places">Where</Heading>
				<ActivityTable label="Place" rows={stats.places} limit={TOP} external />
			</section>
		{/if}
		{#each [{ id: 'liked', title: 'Liked', rows: stats.liked }, { id: 'reposted', title: 'Reposted', rows: stats.reposted }, { id: 'replied', title: 'Replied to', rows: stats.replied }] as list (list.id)}
			{#if list.rows.length}
				<section aria-labelledby="people-{list.id}">
					<Heading id="people-{list.id}">{list.title}</Heading>
					<BarList label="{list.title} most" unit="posts" rows={list.rows.slice(0, TOP)} />
				</section>
			{/if}
		{/each}
	</div>
</div>

<style>
	.people-stats {
		display: grid;
		gap: var(--space-7);
	}

	.lead,
	.tables {
		display: grid;
		gap: var(--space-7);
	}

	.tables {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
	}

	section {
		min-width: 0;
	}

	section > :global(.heading),
	.titled {
		margin-bottom: var(--space-4);
	}

	.titled {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.charts {
		display: grid;
		gap: var(--space-6);
	}

	@media (min-width: 1000px) {
		.lead {
			grid-template-columns: minmax(20rem, 24rem) minmax(0, 1fr);
		}
	}
</style>
