<script lang="ts">
	import { BarChart, BarList, Heading, StatTable } from '$lib/components/ui';
	import { EMPTY_PEOPLE, isHandle, type PeopleMap } from '$lib/people';
	import { siteSearch } from '$lib/page-commands.svelte';
	import { peopleStats } from '$lib/people-stats';
	import { postStats, type ActivityRow, type StatsData, type WritingRow } from '$lib/post-stats';
	import ActivityTable from './ActivityTable.svelte';
	import YearStats from './YearStats.svelte';

	interface Props {
		/** One small entry per public post; every figure is worked out from these. */
		data: StatsData;
		/** The day the spans of time are counted back from. */
		now?: Date;
		/** The owner's own figures, shown to nobody else. Leave out for visitors. */
		unpublished?: { drafts: number; onHill: number; queued?: number };
		/** Accounts and sites grouped into people: each group is one row of People, opening to its accounts. */
		people?: PeopleMap;
		/** The people page, for the owner: it is theirs alone, so nobody else is shown the way. */
		peopleHref?: string;
	}

	let { data, now = new Date(), unpublished, people = EMPTY_PEOPLE, peopleHref }: Props = $props();

	const PEOPLE = 12;
	const WRITING = 10;
	const stats = $derived(postStats(data, now));
	/** A person opens the site's search on the posts by their accounts; a site with no account, on its name. */
	function findPerson(row: ActivityRow) {
		const members = (row.parts?.length ? row.parts : [row]).map((each) => each.id ?? each.label);
		const handles = members.filter(isHandle);
		siteSearch.ask = handles.length ? { query: '', filters: { Author: handles } } : { query: members[0] ?? row.label };
	}
	const persons = $derived(peopleStats(data, people, now).people);
	const bars = (rows: WritingRow[]) => rows.slice(0, WRITING).map(({ label, href, icon, date, words }) => ({ label, href, icon, note: date, value: words }));
	const figure = (value: number) => value.toLocaleString('en-US');
	const ownRows = $derived(
		unpublished
			? [
					{ label: 'Drafts', values: [figure(unpublished.drafts)] },
					{ label: 'On the hill chart', indent: true, values: [figure(unpublished.onHill)] },
					...(unpublished.queued === undefined ? [] : [{ label: 'Waiting to be sent', values: [figure(unpublished.queued)] }])
				]
			: []
	);
</script>

<!-- Casey's own posts as numbers: figures over three spans of time, months as bars, kinds, tags and words. Likes and reposts of other people's posts are in the charts and counted apart at the foot. -->
<div class="post-stats">
	<div class="lead">
		<section aria-labelledby="stats-figures">
			<Heading id="stats-figures">Stats</Heading>
			<StatTable label="Stats" columns={stats.columns} rows={stats.rows} />
			{#if ownRows.length}
				<div class="own"><StatTable label="Unpublished" rows={ownRows} /></div>
			{/if}
		</section>
		<section aria-labelledby="stats-charts">
			<Heading id="stats-charts">Charts</Heading>
			<div class="charts">
				<BarChart title="Posts a month" series={stats.series} buckets={stats.months} />
				<BarChart title="Words a month" series={stats.wordSeries} buckets={stats.wordMonths} />
			</div>
		</section>
	</div>
	<div class="tables">
		<section aria-labelledby="stats-types">
			<Heading id="stats-types">Types</Heading>
			<ActivityTable label="Type" rows={stats.types} />
		</section>
		{#if stats.tags.length}
			<section aria-labelledby="stats-tags">
				<Heading id="stats-tags">Tags</Heading>
				<ActivityTable label="Tag" rows={stats.tags.slice(0, PEOPLE)} />
			</section>
		{/if}
		{#if stats.recent.length}
			<section aria-labelledby="stats-recent">
				<Heading id="stats-recent">Latest</Heading>
				<BarList label="Latest posts by words" unit="words" rows={bars(stats.recent)} />
			</section>
			<section aria-labelledby="stats-longest">
				<Heading id="stats-longest">Longest</Heading>
				<BarList label="Longest posts by words" unit="words" rows={bars(stats.longest)} />
			</section>
		{/if}
	</div>
	<!-- One year at a time, read several ways. -->
	<YearStats {data} {now} address />
	<!-- Other people's posts brought back to the site, apart from Casey's own above. -->
	{#if stats.saved.length || persons.length}
		<div class="tables others">
			{#if stats.saved.length}
				<section aria-labelledby="stats-saved">
					<Heading id="stats-saved">Likes and reposts</Heading>
					<ActivityTable label="Type" rows={stats.saved} />
				</section>
			{/if}
			{#if persons.length}
				<section aria-labelledby="stats-people">
					<Heading id="stats-people">{#if peopleHref}<a class="more" href={peopleHref}>People</a>{:else}People{/if}</Heading>
					<ActivityTable label="Person" rows={persons.slice(0, PEOPLE)} external onpick={findPerson} />
				</section>
			{/if}
		</div>
	{/if}
</div>

<style>
	.post-stats {
		display: grid;
		gap: var(--space-7);
	}

	.lead,
	.tables {
		display: grid;
		gap: var(--space-7) var(--space-7);
	}

	.tables {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
	}

	.others {
		padding-top: var(--space-6);
		border-top: 1px solid var(--border);
	}

	section {
		min-width: 0;
	}

	section > :global(.heading) {
		margin-bottom: var(--space-4);
	}

	.more {
		color: inherit;
		text-decoration: none;
	}

	.more::after {
		content: ' →';
		color: var(--text-muted);
	}

	.more:hover {
		text-decoration: underline;
		text-underline-offset: var(--underline-offset);
	}

	.charts {
		display: grid;
		gap: var(--space-6);
	}

	.own {
		margin-top: var(--space-5);
		padding-top: var(--space-4);
		border-top: 1px solid var(--border);
	}

	@media (min-width: 1000px) {
		.lead {
			grid-template-columns: minmax(20rem, 24rem) minmax(0, 1fr);
		}
	}
</style>
