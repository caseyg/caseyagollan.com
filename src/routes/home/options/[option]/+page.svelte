<script lang="ts">
	import Nav from '$lib/components/Nav.svelte';
	import HCard from '$lib/components/HCard.svelte';
	import SkillsGraph from '$lib/components/SkillsGraph.svelte';
	import PersistentDocument from '$lib/components/PersistentDocument.svelte';
	import HomeNow from '$lib/components/home/HomeNow.svelte';
	import LatestPosts from '$lib/components/home/LatestPosts.svelte';
	import GraphHero from '$lib/components/home/GraphHero.svelte';
	import { PostCard, PostFeed } from '$lib/components/posts';
	import { Button, Corner, Divider, SegmentedPill } from '$lib/components/ui';
	import TelescopicText from '$lib/components/ui/TelescopicText.svelte';
	import { HOME_BIO } from '$lib/home-insights';
	import { HOME_OPTIONS } from '$lib/home-options';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const option = $derived(data.option);
	const current = $derived(HOME_OPTIONS.find(({ value }) => value === option) ?? HOME_OPTIONS[0]);
	const menu = HOME_OPTIONS.map((item) => ({ ...item, href: `/home/options/${item.value}` }));
	const about = '/home/options/about';
	let graphFocus: string | null = $state('Casey');
</script>

<svelte:head>
	<title>{current.label} - Homepage options</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<Nav currentPage="home" />
<Corner as="nav" side="start" aria-label="Homepage options">
	<SegmentedPill size="md" tone="quiet" compact segments={[{ label: current.label, href: `/home/options/${option}`, icon: current.icon, current: true, menu, menuActive: option }]} />
</Corner>

{#snippet hello()}
	<div class="hello"><TelescopicText source={data.homeText} /></div>
{/snippet}

{#snippet heading(title: string, href = '/posts/', more = 'All posts')}
	<header class="heading">
		<h2>{title}</h2>
		<Button size="sm" variant="quiet" {href}>{more}</Button>
	</header>
{/snippet}

{#snippet graph()}
	<SkillsGraph bind:focusNodeId={graphFocus} />
{/snippet}

{#snippet card()}
	<div class="profile"><HCard /></div>
{/snippet}

{#if option === 'strip'}
	<!-- 1. The page as it is, the graph a little shorter, and a row of the latest posts under it. -->
	<section class="hero hero--short">
		<div class="pane-graph">{@render graph()}</div>
		<div class="pane-side"><PersistentDocument content={HOME_BIO} /></div>
	</section>
	<section class="band band--tight">
		{@render heading('Latest')}
		<LatestPosts variant="cards" posts={data.latest.slice(0, 4)} />
	</section>
	<section class="band">{@render hello()}</section>
	<section class="band"><HomeNow /></section>
	<section class="band band--tight">{@render card()}</section>
{:else if option === 'pane'}
	<!-- 2. The graph keeps the first screen; the pane beside it lists the latest posts instead of the bio. -->
	<section class="hero">
		<div class="pane-graph">{@render graph()}</div>
		<div class="pane-side">
			{@render heading('Latest')}
			<LatestPosts wrap posts={data.latest.slice(0, 6)} />
		</div>
	</section>
	<section class="band">{@render hello()}</section>
	<section class="band"><HomeNow /></section>
	<section class="band band--tight">{@render card()}</section>
{:else if option === 'feed'}
	<!-- 3. A hello, then the posts themselves. The graph and the longer bio live on the about page. -->
	<section class="band band--top band--reading">
		{@render hello()}
		<p class="actions"><Button size="sm" href={about}>About</Button></p>
	</section>
	<section class="band band--reading band--tight">
		<PostFeed posts={data.feed} />
		<p class="actions actions--center"><Button href="/posts/">All posts</Button></p>
	</section>
	<section class="band band--reading band--tight">{@render card()}</section>
{:else if option === 'columns'}
	<!-- 4. Who, on the left and staying put; what's new, on the right and scrolling. -->
	<div class="columns band band--top">
		<aside class="who">
			{@render hello()}
			<HomeNow show="now" />
			<p class="actions"><Button size="sm" href={about}>About</Button></p>
			{@render card()}
		</aside>
		<main class="what">
			<PostFeed posts={data.feed} />
			<p class="actions actions--center"><Button href="/posts/">All posts</Button></p>
		</main>
	</div>
{:else if option === 'front'}
	<!-- 5. A front page: the newest article large with other recent ones beside it, notes in one row, the graph with the bio that rewrites itself, then Now. -->
	<section class="band band--top">{@render hello()}</section>
	<section class="band band--tight">
		{@render heading('Articles', '/type/articles/', 'All articles')}
		<div class="front">
			<div>{#each data.articleCards.slice(0, 1) as post (post.filePath)}<PostCard {post} featured showType={false} />{/each}</div>
			<div>
				{#each data.articleCards.slice(1) as post, i (post.filePath)}
					{#if i > 0}<Divider />{/if}
					<PostCard {post} compact showType={false} />
				{/each}
			</div>
		</div>
	</section>
	<section class="band band--tight">
		{@render heading('Notes', '/type/notes/', 'All notes')}
		<div class="note-row">
			{#each data.noteCards as post (post.filePath)}<PostCard {post} compact showType={false} />{/each}
		</div>
	</section>
	<GraphHero size="band" />
	<section class="band band--tight">
		{@render heading('Now', '/home/options/now', 'More')}
		<div class="index-now"><HomeNow show="now" /></div>
	</section>
	<section class="band band--tight">{@render card()}</section>
{:else if option === 'index'}
	<!-- 6. A contents page: a hello and three plain lists. -->
	<section class="band band--top">{@render hello()}</section>
	<section class="band band--tight index">
		<div>
			{@render heading('Articles', '/type/articles/', 'All')}
			<LatestPosts posts={data.articles} />
		</div>
		<div>
			{@render heading('Notes', '/type/notes/', 'All')}
			<LatestPosts posts={data.notes} />
		</div>
		<div>
			{@render heading('Now', '/home/options/now', 'More')}
			<div class="index-now"><HomeNow show="now" /></div>
			{@render card()}
		</div>
	</section>
{:else if option === 'now'}
	<!-- /now: what Currently becomes, a page of its own that the homepage gives the first lines of. -->
	<section class="band band--top band--reading"><HomeNow /></section>
	<section class="band band--reading band--tight">{@render card()}</section>
{:else}
	<!-- The about page the shorter homepages point to: the graph, the bio, Currently and Exploring. -->
	<section class="hero">
		<div class="pane-graph">{@render graph()}</div>
		<div class="pane-side"><PersistentDocument content={HOME_BIO} /></div>
	</section>
	<section class="band">{@render hello()}</section>
	<section class="band"><HomeNow /></section>
	<section class="band band--tight">{@render card()}</section>
	<img src="/sisu.gif" alt="Monument to Finnish Sisu. Rocks are arranged into a large mound at the edge of a grassy plateau, overlooking fields, forests, and lakes, under a bright cloudy sky." class="sisu" />
{/if}

<style>
	.band {
		box-sizing: border-box;
		max-width: var(--content-max-width);
		margin: 0 auto;
		padding: var(--spacing-lg) var(--spacing-md);
		font-size: var(--fs-base);
	}

	.band--tight {
		padding-top: var(--space-5);
		padding-bottom: var(--space-6);
	}

	.band--top {
		padding-top: calc(var(--nav-lane) + var(--space-7));
	}

	.band--reading {
		max-width: calc(var(--measure) + 2 * var(--spacing-md));
	}

	.hello {
		font-size: clamp(2rem, 5.2vw, 4.5rem);
		font-weight: var(--fw-regular);
		line-height: 1.15;
		letter-spacing: var(--tracking-tight);
	}

	.band--reading .hello,
	.who .hello {
		font-size: clamp(2rem, 4vw, 3rem);
	}

	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-3);
	}

	.heading h2 {
		margin: 0;
		font-size: var(--fs-2xl);
		font-weight: var(--fw-regular);
		line-height: 1.3;
		letter-spacing: var(--tracking-tight);
	}

	.actions {
		display: flex;
		gap: var(--space-2);
		margin: var(--space-5) 0 0;
	}

	.actions--center {
		justify-content: center;
		margin-top: var(--space-6);
	}

	.profile {
		padding-top: var(--spacing-md);
		border-top: 1px solid var(--border-subtle);
	}

	/* The graph beside a pane, as the homepage has it. */
	.hero {
		display: grid;
		grid-template-columns: 2fr 1fr;
		height: 100dvh;
		min-height: 500px;
		border-bottom: 1px solid var(--border);
	}

	.hero--short {
		height: 62dvh;
		min-height: 420px;
	}

	.pane-graph {
		min-width: 0;
		min-height: 0;
		overflow: hidden;
		border-right: 1px solid var(--border);
	}

	.pane-side {
		padding: var(--spacing-md);
		padding-top: calc(var(--nav-lane) + var(--space-4));
		overflow-y: auto;
		font-size: var(--fs-base);
	}


	/* Two columns */
	.columns {
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
		gap: var(--spacing-lg);
		align-items: start;
	}

	.who {
		position: sticky;
		top: calc(var(--nav-lane) + var(--space-7));
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
	}

	.who .actions {
		margin: 0;
	}

	.what {
		max-width: var(--measure);
	}

	/* Front page */
	.front {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		gap: var(--spacing-lg);
		align-items: start;
	}

	/* Notes in one row: side by side where they fit, a row to swipe along where they don't. */
	.note-row {
		display: grid;
		grid-auto-columns: minmax(17rem, 1fr);
		grid-auto-flow: column;
		gap: var(--space-4);
		align-items: start;
		overflow-x: auto;
		scroll-snap-type: x proximity;
		scrollbar-width: thin;
	}

	.note-row > :global(*) {
		min-width: 0;
		scroll-snap-align: start;
	}

	/* Index */
	.index {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--spacing-lg);
		align-items: start;
	}

	.index-now {
		margin-bottom: var(--space-5);
	}

	.index-now :global(h2) {
		display: none;
	}

	.sisu {
		display: block;
		width: 50vw;
		max-width: var(--content-max-width);
		margin: var(--spacing-lg) auto;
		padding: 0 var(--spacing-md);
	}

	@media (max-width: 900px) {
		.hero,
		.hero--short {
			grid-template-columns: 1fr;
			height: auto;
		}

		.pane-graph {
			height: 55dvh;
			border-right: 0;
			border-bottom: 1px solid var(--border);
		}

		.pane-side {
			padding-top: var(--spacing-md);
		}

		.columns,
		.front,
		.index {
			grid-template-columns: 1fr;
		}

		.who {
			position: static;
		}

		.sisu {
			width: 100%;
		}
	}
</style>
