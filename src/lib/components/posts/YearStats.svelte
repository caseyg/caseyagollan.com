<script lang="ts">
	import { BarChart, BarList, Blank, CellGrid, CompareBars, Fold, Heading, LineList, StatTable, WordCloud } from '$lib/components/ui';
	import YearScrubber from './YearScrubber.svelte';
	import { tick } from 'svelte';
	import { replaceState } from '$app/navigation';
	import { placeHolder } from '$lib/hold-place';
	import { page } from '$app/state';
	import { siteSearch } from '$lib/page-commands.svelte';
	import { SEARCH_QUERY_PARAM } from '$lib/opensearch';
	import type { StatsData } from '$lib/post-stats';
	import { spanInAddress, spanStats, statYears, yearAddress, yearOutline, yearsOverview, type OutlineRow } from '$lib/year-stats';

	interface Props {
		/** One small entry per public post, and the words of each year. */
		data: StatsData;
		/** Today: the year still going is counted to it. */
		now?: Date;
		/** The year shown first; the newest with posts when left out. */
		year?: number;
		/** Keeps the year picked in the page's address (`?year=2018`), and starts from the one named there. */
		address?: boolean;
		/** Told the span in hand and its sections as rows, each with its headline figure, whenever they change: for an index of the page. */
		onoutline?: (outline: { label: string; rows: OutlineRow[] }) => void;
	}

	let { data, now = new Date(), year: start, address = false, onoutline }: Props = $props();

	const years = $derived(statYears(data));
	const overview = $derived(yearsOverview(data, now));
	/** The years picked: the first and the last, the same for one year. */
	let picked = $state<[number, number] | undefined>();
	const year = $derived(picked?.[1] ?? start ?? years[0] ?? now.getFullYear());
	const first = $derived(picked?.[0] ?? year);
	const stats = $derived(spanStats(data, first, year, now));
	const span = $derived(stats.label);
	let section: HTMLElement | undefined = $state();

	// The page is built ahead of time, so the address is read in the browser: a year named there is
	// picked, and the section brought into view, since that is what the link was to.
	$effect(() => {
		if (!address) return;
		const named = spanInAddress(location.href, years);
		if (named === undefined) return;
		picked = named;
		// A link to one of its sections (`#year-words`) goes there itself.
		if (!location.hash) section?.scrollIntoView({ block: 'start' });
	});

	function pick(next: number, from: number = next) {
		picked = [from, next];
		if (!address) return;
		// No history is added: Back leaves the page.
		const to = yearAddress(location.href, next, from);
		if (to !== location.href) try { replaceState(to, page.state); } catch { /* The router isn't up yet: the next pick writes it. */ }
	}
	/** A word opens the site's search on it, within the years in hand. Its link, followed any other way, searches every year. */
	const searchFor = (word: string) => `/?${SEARCH_QUERY_PARAM}=${encodeURIComponent(word)}`;
	const find = (word: string) => {
		siteSearch.ask = { query: word, filters: { Year: years.filter((each) => each >= first && each <= year).map(String) } };
	};
	const inHand = () => years.filter((each) => each >= first && each <= year).map(String);
	/** A network's row opens search on the posts brought back from it, by their tag, within the years in hand. */
	const findTag = (tag?: string) => {
		if (tag) siteSearch.ask = { query: '', filters: { Tag: [tag], Year: inHand() } };
	};
	/** A row of the comparison opens search on that kind of post, or on every post, within the years in hand. */
	const findKind = (types?: string[]) => {
		siteSearch.ask = { query: '', filters: { ...(types ? { Type: types } : {}), Year: inHand() } };
	};
	// Scrubbing redraws every reading at a new height. The heading nearest the top comes to rest
	// under the navigation and stays there from year to year, so the page doesn't jump about.
	const holder = placeHolder(
		() => section,
		'#year-in-hand, .layers .title',
		() => (section ? parseFloat(getComputedStyle(section).scrollMarginTop) || 0 : 0)
	);
	$effect(() => () => holder.release());
	const scrub = (next: number, from: number) =>
		holder.through(async () => {
			pick(next, from);
			await tick();
		});
	/** The years with posts, oldest first, as the scrubber runs. */
	const stops = $derived([...years].reverse());
	const counts = $derived(Object.fromEntries(overview.rows.map((row) => [row.year, row.cells.reduce((sum, cell) => sum + (cell?.value ?? 0), 0)])));
	/** Whether the data names linked sites at all: only the owner's does, and only then is there a place for them. */
	const sited = $derived(data.entries.some((entry) => entry.k?.length));
	const words = $derived(stats.words);
	const outline = $derived(yearOutline(stats, sited));
	/** Each section's headline figure, shown on its row while it is folded. */
	const lead = $derived(Object.fromEntries(outline.map((row) => [row.id, row.figure])));
	$effect(() => onoutline?.({ label: span, rows: outline }));
	/** The sections unfolded, where they fold: on a narrow page. */
	const open = $state<Record<string, boolean>>({ 'year-days': true });
	const EMOJI = 8;
	const QUESTIONS = 12;
	const figure = (n: number) => n.toLocaleString('en-US');
	const plural = (n: number, one: string) => `${figure(n)} ${one}${n === 1 ? '' : 's'}`;
	const against = $derived(stats.compare?.then ?? (first < year ? `${2 * first - year - 1}–${first - 1}` : year - 1));
</script>

<!--
	Casey's own posts a year at a time. Every year is first drawn at once, a row each and a square per
	week, which is also how a year is picked (its label, or any of its squares). The year in hand is
	then read several ways: its days with the word that was each month's, the hours of its weeks and
	its longest sitting, where its posts were first posted, how long they ran, the same stretch of the
	year before, whose words they are where an AI wrote some, the words that were this year's and no
	other's, habits of the writing, the questions it asked, what its pictures show, its busiest day
	and, for the owner, the sites it linked. Words, habits and questions are read from Casey's own
	words only. Likes and reposts count only in the comparison, on rows of their own.
-->
{#if years.length}
<section class="year-stats" aria-labelledby="year-in-hand" bind:this={section}>
	<header class="hand">
		<Heading id="year-in-hand" size="display">{span}</Heading>
		<p class="sum">{plural(stats.posts, 'post')} · {plural(stats.wordCount, 'word')}</p>
	</header>
	<div class="layers">
		<Fold id="year-days" title="Days" figure={lead['year-days']} level={3} bind:open={open['year-days']}>
			<CellGrid label="Posts each day of {span}, with the word of each month" rows={stats.days.rows} unit="posts" wordHref={searchFor} onword={find} />
			<StatTable label="Days of {span}" rows={stats.days.figures} />
		</Fold>
		<Fold id="year-hours" title="Hours" figure={lead['year-hours']} level={3} bind:open={open['year-hours']}>
			<CellGrid label="Posts by hour of the week in {span}" rows={stats.hours.rows} ticks={stats.hours.ticks} unit="posts" />
			{#if stats.hours.figures.length}<StatTable label="Hours of {span}" rows={stats.hours.figures} />{/if}
		</Fold>
		<Fold id="year-words" title="Words of {span}" figure={lead['year-words']} level={3} bind:open={open['year-words']}>
			{#if stats.words?.top.length}
				<WordCloud label="Words that were {span}'s more than any other year's" words={(stats.words?.top ?? []).map(([text, count]) => ({ text, count, href: searchFor(text) }))} onpick={find} />
				<StatTable
					label="Words of {span}"
					wordHref={searchFor}
					onword={find}
					rows={words ? [
						...(words.fresh.length ? [{ label: 'New this year', values: [''] }, { label: words.fresh.join(', '), words: words.fresh, indent: true, values: [''] }] : []),
						...(words.distinct ? [{ label: 'Different words', gap: words.fresh.length > 0, values: [figure(words.distinct)] }, { label: 'Used once', values: [figure(words.once)] }] : []),
						...(words.onceSome.length ? [{ label: words.onceSome.join(', '), words: words.onceSome, indent: true, values: [''] }] : []),
						...(words.emoji.length ? [{ label: 'Emoji', gap: true, values: [words.emoji.slice(0, EMOJI).map(([emoji, count]) => (count > 1 ? `${emoji} ${count}` : emoji)).join('  ')] }] : [])
					] : []}
				/>
			{:else}<Blank label="No words of {span}" />{/if}
		</Fold>
		<Fold id="year-voice" title="Voice" figure={lead['year-voice']} level={3} bind:open={open['year-voice']}>
			{#if stats.voice.length}<StatTable label="Habits of the writing in {span}" rows={stats.voice} wordHref={searchFor} onword={find} />{:else}<Blank label="No habits of writing in {span}" />{/if}
		</Fold>
		<Fold id="year-questions" title="Questions" figure={lead['year-questions']} level={3} bind:open={open['year-questions']}>
			{#if stats.words?.questions.length}<LineList label="Questions asked in {span}" lines={(stats.words?.questions ?? []).slice(0, QUESTIONS).map(([text, href]) => ({ text, href }))} />{:else}<Blank label="No questions in {span}" />{/if}
		</Fold>
		<Fold id="year-whose" title="Whose words" figure={lead['year-whose']} level={3} bind:open={open['year-whose']}>
			{#if stats.whose}<StatTable label="Whose words the posts of {span} are" columns={['Words', '']} rows={stats.whose ?? []} />{:else}<Blank label="No words by anyone else in {span}" />{/if}
		</Fold>
		<Fold id="year-from" title="First posted on" figure={lead['year-from']} level={3} bind:open={open['year-from']}>
			{#if stats.first.length > 1}<BarList label="Where the posts of {span} were first posted" unit="posts" rows={stats.first} onpick={(row) => findTag(stats.first[row]?.tag)} />{:else}<Blank label="Posts of {span} were first posted in one place" />{/if}
		</Fold>
		<Fold id="year-lengths" title="Lengths" figure={lead['year-lengths']} level={3} bind:open={open['year-lengths']}>
			<BarChart title="Posts by words" buckets={stats.lengths.buckets} />
			{#if stats.lengths.figures.length}<StatTable label="Lengths in {span}" rows={stats.lengths.figures} />{/if}
		</Fold>
		<Fold id="year-compare" title="Against {against}{stats.compare?.through ? `, to ${stats.compare.through}` : ''}" figure={lead['year-compare']} level={3} bind:open={open['year-compare']}>
			{#if stats.compare}<CompareBars label="{span} against {stats.compare?.then}" nowLabel={span} thenLabel={String(stats.compare?.then)} rows={(stats.compare?.rows ?? []).map((row) => ({ ...row, href: `/${year}/` }))} onpick={(row) => findKind(stats.compare?.rows[row]?.types)} />{:else}<Blank label="Nothing to set {span} against" />{/if}
		</Fold>
		<Fold id="year-pictures" title="Pictures" figure={lead['year-pictures']} level={3} bind:open={open['year-pictures']}>
			{#if stats.pictures}
				{#if stats.pictures?.seen.length}<WordCloud label="What the pictures of {span} show, by their descriptions" words={(stats.pictures?.seen ?? []).map(([text, count]) => ({ text, count, href: searchFor(text) }))} onpick={find} />{/if}
				<CellGrid label="Pictures of {span} in order, filled where described" rows={stats.pictures?.rows ?? []} />
				<StatTable label="Pictures of {span}" rows={stats.pictures?.figures ?? []} />
			{:else}<Blank label="No pictures in {span}" />{/if}
		</Fold>
		<Fold id="year-biggest" title="Busiest day" figure={lead['year-biggest']} level={3} bind:open={open['year-biggest']}>
			{#if stats.biggest}
				<StatTable label="The busiest day of {span}" rows={[{ label: stats.biggest?.label ?? '', href: stats.biggest?.href, values: [plural(stats.biggest?.count ?? 0, 'post')] }]} />
				<BarList label="Posts of {stats.biggest?.label} by words" unit="words" rows={stats.biggest?.rows ?? []} />
			{:else}<Blank label="No busiest day in {span}" />{/if}
		</Fold>
		{#if sited}
			<Fold id="year-sites" title="Sites linked" figure={lead['year-sites']} level={3} bind:open={open['year-sites']}>
				{#if stats.sites.length}<BarList label="Sites linked most in {span}" unit="posts" rows={stats.sites} onpick={(row) => find(stats.sites[row]?.label ?? '')} />{:else}<Blank label="No sites linked in {span}" />{/if}
			</Fold>
		{/if}
		<Fold id="years" title="Years" figure={plural(years.length, 'year')} level={3} bind:open={open.years}>
			<CellGrid label="Posts each week of every year" rows={overview.rows} unit="posts" picked={overview.rows.flatMap((row, at) => (row.year >= first && row.year <= year ? [at] : []))} onpick={(row) => pick(overview.rows[row].year)} />
			<StatTable label="All the years" rows={overview.figures} />
		</Fold>
	</div>
	{#if stops.length > 1}
		<!-- Stays at the foot of the window for as long as the section is on screen. -->
		<div class="scrubber"><YearScrubber years={stops} {year} from={first} {counts} onpick={scrub} /></div>
	{/if}
</section>
{/if}

<style>
	.year-stats {
		/* Clear of the pinned navigation when a link to a year scrolls here. */
		scroll-margin-top: calc(var(--nav-lane) + var(--space-4));
		/* The scrubber holds the reader's place itself (`hold-place.ts`), the same in every browser. */
		overflow-anchor: none;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
	}

	.hand {
		display: grid;
		gap: var(--space-2);
	}

	.sum {
		margin: 0;
		color: var(--text-secondary);
		font-variant-numeric: tabular-nums;
	}

	/* Floats at the foot of the window while any of the section shows, and rests at the section's end. */
	.scrubber {
		position: sticky;
		bottom: var(--space-4);
		z-index: 2;
		justify-self: center;
		width: min(100%, 30rem);
	}

	@media print {
		.scrubber {
			display: none;
		}
	}

	.layers {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		border-bottom: 1px solid var(--border);
	}

	@media (min-width: 64rem) {
		.layers {
			border-bottom: 0;
		}
	}
</style>
