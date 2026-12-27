<script lang="ts">
	import { BarChart, BarList, CellGrid, CompareBars, Heading, SegmentedPill, StatTable, WordCloud } from '$lib/components/ui';
	import type { StatsData } from '$lib/post-stats';
	import { statYears, yearStats } from '$lib/year-stats';

	interface Props {
		/** One small entry per public post, and the words of each year. */
		data: StatsData;
		/** Today: the year still going is counted to it. */
		now?: Date;
		/** The year shown first; the newest with posts when left out. */
		year?: number;
	}

	let { data, now = new Date(), year: start }: Props = $props();

	const years = $derived(statYears(data));
	let picked = $state<string | undefined>();
	const year = $derived(+(picked ?? start ?? years[0] ?? now.getFullYear()));
	const stats = $derived(yearStats(data, year, now));
	const EMOJI = 8;
</script>

<!--
	One year of Casey's own posts read several ways, the year picked above them: its days, the hours
	of its weeks, how long its posts ran, the same stretch of the year before, its words, its busiest
	day, its pictures and, for the owner, the sites it linked. Likes and reposts count only in the
	comparison with the year before, on rows of their own.
-->
{#if years.length}
<section class="year-stats" aria-labelledby="year-stats-heading">
	<div class="head">
		<Heading id="year-stats-heading">Year</Heading>
		{#if years.length > 1}
			<div class="years">
				<SegmentedPill label="Year" size="md" tone="quiet" segments={years.map((one) => ({ value: String(one), label: String(one) }))} value={String(year)} onValueChange={(value) => (picked = value)} />
			</div>
		{/if}
	</div>
	<div class="layers">
		<section aria-labelledby="year-days">
			<Heading id="year-days" level={3} size="subtitle">Days</Heading>
			<CellGrid label="Posts each day of {year}" rows={stats.days.rows} unit="posts" />
			<StatTable label="Days of {year}" rows={stats.days.figures} />
		</section>
		<section aria-labelledby="year-hours">
			<Heading id="year-hours" level={3} size="subtitle">Hours</Heading>
			<CellGrid label="Posts by hour of the week in {year}" rows={stats.hours.rows} ticks={stats.hours.ticks} unit="posts" />
			{#if stats.hours.figures.length}<StatTable label="Hours of {year}" rows={stats.hours.figures} />{/if}
		</section>
		<section aria-labelledby="year-lengths">
			<Heading id="year-lengths" level={3} size="subtitle">Lengths</Heading>
			<BarChart title="Posts by words" buckets={stats.lengths.buckets} />
			{#if stats.lengths.figures.length}<StatTable label="Lengths in {year}" rows={stats.lengths.figures} />{/if}
		</section>
		{#if stats.compare}
			<section aria-labelledby="year-compare">
				<Heading id="year-compare" level={3} size="subtitle">Against {stats.compare.then}{#if stats.compare.through}<span class="through">, to {stats.compare.through}</span>{/if}</Heading>
				<CompareBars label="{year} against {stats.compare.then}" nowLabel={String(year)} thenLabel={String(stats.compare.then)} rows={stats.compare.rows} />
			</section>
		{/if}
		{#if stats.words?.top.length}
			<section aria-labelledby="year-words">
				<Heading id="year-words" level={3} size="subtitle">Words</Heading>
				<WordCloud label="Words used most in {year}" words={stats.words.top.map(([text, count]) => ({ text, count }))} />
				<StatTable
					label="Words of {year}"
					rows={[
						{ label: 'Different words', values: [stats.words.distinct.toLocaleString('en-US')] },
						{ label: 'Used once', values: [stats.words.once.toLocaleString('en-US')] },
						...(stats.words.onceSome.length ? [{ label: stats.words.onceSome.join(', '), indent: true, values: [''] }] : []),
						...(stats.words.emoji.length ? [{ label: 'Emoji', gap: true, values: [stats.words.emoji.slice(0, EMOJI).map(([emoji, count]) => (count > 1 ? `${emoji} ${count}` : emoji)).join('  ')] }] : [])
					]}
				/>
			</section>
		{/if}
		{#if stats.words?.monthRows.length}
			<section aria-labelledby="year-month-words">
				<Heading id="year-month-words" level={3} size="subtitle">A word for each month</Heading>
				<StatTable label="The word of each month of {year}" rows={stats.words.monthRows} />
			</section>
		{/if}
		{#if stats.biggest}
			<section aria-labelledby="year-biggest">
				<Heading id="year-biggest" level={3} size="subtitle">Busiest day: <a href={stats.biggest.href}>{stats.biggest.label}</a></Heading>
				<StatTable label="The busiest day of {year}" rows={[{ label: 'Posts', values: [stats.biggest.count.toLocaleString('en-US')] }]} />
				<BarList label="Posts of {stats.biggest.label} by words" unit="words" rows={stats.biggest.rows} />
			</section>
		{/if}
		{#if stats.pictures}
			<section aria-labelledby="year-pictures">
				<Heading id="year-pictures" level={3} size="subtitle">Pictures described</Heading>
				<CellGrid label="Pictures of {year} in order, filled where described" rows={stats.pictures.rows} />
				<StatTable label="Pictures of {year}" rows={stats.pictures.figures} />
			</section>
		{/if}
		{#if stats.sites.length}
			<section aria-labelledby="year-sites">
				<Heading id="year-sites" level={3} size="subtitle">Sites linked</Heading>
				<BarList label="Sites linked most in {year}" unit="posts" rows={stats.sites} />
			</section>
		{/if}
	</div>
</section>
{/if}

<style>
	.year-stats {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-6);
		padding-top: var(--space-6);
		border-top: 1px solid var(--border);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3) var(--space-5);
	}

	/* Years past the width of a phone scroll sideways. */
	.years {
		min-width: 0;
		max-width: 100%;
		overflow-x: auto;
		scrollbar-width: none;
	}

	.layers {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
		gap: var(--space-7);
	}

	.layers > section {
		display: grid;
		align-content: start;
		gap: var(--space-4);
		min-width: 0;
	}

	.through {
		color: var(--text-muted);
		font-weight: var(--fw-regular);
	}

	.layers a {
		color: inherit;
	}
</style>
