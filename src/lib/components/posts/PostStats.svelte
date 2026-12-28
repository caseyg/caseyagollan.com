<script lang="ts">
	import { BarChart, BarList, Fold, FoldIndex, Heading, StatTable } from '$lib/components/ui';
	import { EMPTY_PEOPLE, isHandle, type PeopleMap } from '$lib/people';
	import { siteSearch } from '$lib/page-commands.svelte';
	import { peopleStats } from '$lib/people-stats';
	import { postStats, type ActivityRow, type StatsData, type WritingRow } from '$lib/post-stats';
	import ActivityTable from './ActivityTable.svelte';
	import { spanStats, statYears, yearOutline, type OutlineRow } from '$lib/year-stats';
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
	const plural = (n: number, one: string) => `${figure(n)} ${one}${n === 1 ? '' : 's'}`;
	/** The sections unfolded, where they fold: on a narrow page. */
	const open = $state<Record<string, boolean>>({});
	/** The year in hand as rows, as the year section tells it; before it has, the newest year's. */
	let told = $state<{ label: string; rows: OutlineRow[] } | undefined>();
	const yearly = $derived.by(() => {
		if (told) return told;
		const year = statYears(data)[0];
		if (year === undefined) return { label: '', rows: [] };
		const newest = spanStats(data, year, year, now);
		return { label: newest.label, rows: yearOutline(newest, data.entries.some((entry) => entry.k?.length)) };
	});
	/** Every section of the page as a row with its headline figure: the year in hand, then all time. */
	const lead = $derived({
		'stats-figures': stats.rows[0]?.values.at(-1) ? `${stats.rows[0].values.at(-1)} posts` : undefined,
		'stats-charts': stats.months.length ? plural(stats.months.length, 'month') : undefined,
		'stats-types': stats.types.length ? figure(stats.types.length) : undefined,
		'stats-tags': figure(stats.tags.length),
		'stats-recent': stats.recent[0] ? new Date(`${stats.recent[0].date.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : undefined,
		'stats-longest': stats.longest[0] ? plural(stats.longest[0].words, 'word') : undefined,
		'stats-saved': figure(stats.saved.reduce((sum, row) => sum + (row.count ?? 0), 0)),
		'stats-people': figure(persons.length)
	} as Record<string, string | undefined>);
	const index = $derived([
		...yearly.rows.map((row, at) => ({ ...row, ...(at === 0 ? { group: yearly.label } : {}) })),
		...(yearly.rows.length ? [{ id: 'years', title: 'Years', figure: plural(statYears(data).length, 'year'), group: 'All time' }] : []),
		{ id: 'stats-figures', title: 'Stats' },
		{ id: 'stats-charts', title: 'Charts' },
		{ id: 'stats-types', title: 'Types' },
		...(stats.tags.length ? [{ id: 'stats-tags', title: 'Tags' }] : []),
		...(stats.recent.length ? [{ id: 'stats-recent', title: 'Latest' }, { id: 'stats-longest', title: 'Longest' }] : []),
		...(stats.saved.length ? [{ id: 'stats-saved', title: 'Likes and reposts' }] : []),
		...(persons.length ? [{ id: 'stats-people', title: 'People' }] : [])
	].map((row) => ({ ...row, figure: row.figure ?? lead[row.id] })));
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

<!--
	Casey's own posts as numbers, a section at a time: the year in hand read several ways, then all
	time (figures over three spans, months as bars, kinds, tags and words), with likes and reposts of
	other people's posts counted apart at the foot. On a narrow page each section folds to a row with
	its headline figure; on a wide one the rows are an index at the side and every section is open.
-->
<div class="post-stats">
	<FoldIndex label="Sections" items={index} />
	<div class="sections">
		<YearStats {data} {now} address onoutline={(outline) => (told = outline)} />
		<div class="all">
			<Heading id="all-time">All time</Heading>
			<div class="folds">
				<Fold id="stats-figures" title="Stats" figure={lead['stats-figures']} level={3} bind:open={open['stats-figures']}>
					<StatTable label="Stats" columns={stats.columns} rows={stats.rows} />
					{#if ownRows.length}<StatTable label="Unpublished" rows={ownRows} />{/if}
				</Fold>
				<Fold id="stats-charts" title="Charts" figure={lead['stats-charts']} level={3} bind:open={open['stats-charts']}>
					<BarChart title="Posts a month" series={stats.series} buckets={stats.months} />
					<BarChart title="Words a month" series={stats.wordSeries} buckets={stats.wordMonths} />
				</Fold>
				<Fold id="stats-types" title="Types" figure={lead['stats-types']} level={3} bind:open={open['stats-types']}>
					<ActivityTable label="Type" rows={stats.types} />
				</Fold>
				{#if stats.tags.length}
					<Fold id="stats-tags" title="Tags" figure={lead['stats-tags']} level={3} bind:open={open['stats-tags']}>
						<ActivityTable label="Tag" rows={stats.tags.slice(0, PEOPLE)} />
					</Fold>
				{/if}
				{#if stats.recent.length}
					<Fold id="stats-recent" title="Latest" figure={lead['stats-recent']} level={3} bind:open={open['stats-recent']}>
						<BarList label="Latest posts by words" unit="words" rows={bars(stats.recent)} />
					</Fold>
					<Fold id="stats-longest" title="Longest" figure={lead['stats-longest']} level={3} bind:open={open['stats-longest']}>
						<BarList label="Longest posts by words" unit="words" rows={bars(stats.longest)} />
					</Fold>
				{/if}
				<!-- Other people's posts brought back to the site, apart from Casey's own above. -->
				{#if stats.saved.length}
					<Fold id="stats-saved" title="Likes and reposts" figure={lead['stats-saved']} level={3} bind:open={open['stats-saved']}>
						<ActivityTable label="Type" rows={stats.saved} />
					</Fold>
				{/if}
				{#if persons.length}
					<Fold id="stats-people" title="People" figure={lead['stats-people']} level={3} bind:open={open['stats-people']}>
						<ActivityTable label="Person" rows={persons.slice(0, PEOPLE)} external onpick={findPerson} />
						{#if peopleHref}<a class="more" href={peopleHref}>All people</a>{/if}
					</Fold>
				{/if}
			</div>
		</div>
	</div>
</div>

<style>
	.post-stats {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-7);
	}

	/* The rows at the side, and every section open beside them, scrolling past. */
	@media (min-width: 64rem) {
		.post-stats {
			grid-template-columns: minmax(13rem, 17rem) minmax(0, 1fr);
			align-items: start;
		}
	}

	.sections,
	.all {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		min-width: 0;
	}

	.sections {
		gap: var(--space-7);
	}

	.all {
		gap: var(--space-5);
	}

	.all > :global(.heading) {
		scroll-margin-top: calc(var(--nav-lane) + var(--space-4));
	}

	.folds {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		border-bottom: 1px solid var(--border);
	}

	@media (min-width: 64rem) {
		.folds {
			border-bottom: 0;
		}
	}

	.more {
		justify-self: start;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}

	.more::after {
		content: ' →';
		color: var(--text-muted);
	}
</style>
