<script lang="ts">
	import { onMount } from 'svelte';
	import Nav from '$lib/components/Nav.svelte';
	import SoundToggle from '$lib/components/SoundToggle.svelte';
	import GraphHero from '$lib/components/home/GraphHero.svelte';
	import HomeAbout from '$lib/components/home/HomeAbout.svelte';
	import HomeTextLive from '$lib/components/home/HomeTextLive.svelte';
	import HomeTile from '$lib/components/home/HomeTile.svelte';
	import PinBoard, { type Pin } from '$lib/components/home/PinBoard.svelte';
	import ContentGraph, { type GraphItem } from '$lib/components/home/ContentGraph.svelte';
	import { GRAPH_MARKDOWN } from '$lib/data/graph-data';
	import { parseGraph } from '$lib/graph-markdown';
	import { fileByBranch, topicBranches } from '$lib/home-topics';
	import { NoteCard, PostCard } from '$lib/components/posts';
	import { Corner, Divider, MasonryGrid, SegmentedPill } from '$lib/components/ui';
	import { liveHomeAbout } from '$lib/home-about-client.svelte';
	import type { Post } from '$lib/posts-types';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const layouts = [
		{ value: 'atlas', label: 'Atlas', href: '/home/options/atlas/', icon: '🗺️' },
		{ value: 'web', label: 'Web', href: '/home/options/web/', icon: '🕸️' },
		{ value: 'paper', label: 'Paper', href: '/home/options/paper/', icon: '📰' },
		{ value: 'board', label: 'Board', href: '/home/options/board/', icon: '📌' },
		{ value: 'broadsheet', label: 'Broadsheet', href: '/home/options/broadsheet/', icon: '🗞️' },
		{ value: 'scatter', label: 'Scatter', href: '/home/options/scatter/', icon: '🃏' },
		{ value: 'margins', label: 'Margins', href: '/home/options/margins/', icon: '✏️' }
	];
	const layout = $derived(layouts.find((item) => item.value === data.variant) ?? layouts[0]);

	const home = liveHomeAbout(() => data.about, () => data.aboutHtml);
	onMount(() => void home.load());

	const lead = $derived(data.articleCards[0]);
	const others = $derived(data.articleCards.slice(1, 4));

	// The board: everything on one wall, writing and the rest shuffled together in a fixed order.
	type Piece = { key: string; kind: 'article' | 'note' | 'graph' | 'currently' | 'exploring' | 'card' | 'photo'; post?: Post; lead?: boolean };
	const pieces = $derived.by(() => {
		const notes = data.noteCards.map((post): Piece => ({ key: post.filePath, kind: 'note', post }));
		const articles = data.articleCards.map((post, i): Piece => ({ key: post.filePath, kind: 'article', post, lead: i === 0 }));
		const order: (Piece | undefined)[] = [
			articles[0], { key: 'card', kind: 'card' }, notes[0], { key: 'graph', kind: 'graph' },
			notes[1], { key: 'currently', kind: 'currently' }, articles[1], notes[2],
			{ key: 'photo', kind: 'photo' }, { key: 'exploring', kind: 'exploring' }, notes[3], articles[2],
			notes[4], articles[3], notes[5]
		];
		return order.filter((piece): piece is Piece => !!piece);
	});
	// Scatter: each piece pinned in one of three loose lanes, staggered so they overlap a little.
	const scatter = $derived.by(() => {
		const a = data.articleCards;
		const n = data.noteCards;
		const at = (key: string, value: Piece | undefined, x: number, y: number, w: number, tilt: number): Pin<Piece> | undefined => (value ? { key, value, x, y, w, tilt } : undefined);
		const article = (i: number): Piece | undefined => (a[i] ? { key: a[i].filePath, kind: 'article', post: a[i], lead: i === 0 } : undefined);
		const note = (i: number): Piece | undefined => (n[i] ? { key: n[i].filePath, kind: 'note', post: n[i] } : undefined);
		return [
			at('a0', article(0), 0, 0, 34, -1.2),
			at('card', { key: 'card', kind: 'card' }, 0.62, 3, 24, 2.2),
			at('n0', note(0), 1, 0, 22, -2.4),
			at('graph', { key: 'graph', kind: 'graph' }, 0.52, 16, 30, 0.8),
			at('n1', note(1), 1, 21, 22, 1.6),
			at('now', { key: 'currently', kind: 'currently' }, 0.02, 35, 26, 1.8),
			at('a1', article(1), 0.98, 43, 24, -1),
			at('photo', { key: 'photo', kind: 'photo' }, 0.46, 50, 24, -2.6),
			at('a2', article(2), 0, 56, 26, -1.6),
			at('n2', note(2), 1, 62, 22, 2.4),
			at('exp', { key: 'exploring', kind: 'exploring' }, 0.5, 69, 30, 1.2),
			at('n3', note(3), 0.03, 76, 24, 1),
			at('a3', article(3), 0.97, 83, 24, -2),
			at('n4', note(4), 0.02, 98, 24, -1.4),
			at('n5', note(5), 0.55, 102, 22, 2)
		].filter((pin): pin is Pin<Piece> => !!pin);
	});

	// The graph sorting the page: every post filed under the first-ring topic whose words it uses most.
	const branches = topicBranches(parseGraph(GRAPH_MARKDOWN));
	const postText = (post: Post) => [post.title, post.summary, post.content, ...[post.category ?? []].flat()].filter(Boolean).join(' ');
	const filed = $derived(fileByBranch([...data.articleCards, ...data.noteCards], branches, postText));
	const slug = (topic: string) => `topic-${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

	// Atlas: the section being read focuses its topic in the graph; a topic pressed in the graph goes to its section.
	let reading = $state<string | null>(null);
	function goToTopic(topic: string) {
		const branch = branches.find((entry) => entry.terms.includes(topic));
		document.getElementById(slug(branch?.topic ?? topic))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
	function spy(node: HTMLElement) {
		const observer = new IntersectionObserver((entries) => {
			for (const entry of entries) if (entry.isIntersecting) reading = (entry.target as HTMLElement).dataset.topic ?? null;
		}, { rootMargin: '-30% 0px -60% 0px' });
		for (const section of node.querySelectorAll('[data-topic]')) observer.observe(section);
		return { destroy: () => observer.disconnect() };
	}

	// Web: the page drawn as the graph. Casey in the middle, the first ring of topics around, posts off the topic they're about.
	type WebNode = { kind: 'hello' } | { kind: 'topic'; topic: string; children: string[] } | Piece;
	const web = $derived.by(() => {
		const items: GraphItem<WebNode>[] = [{ key: 'casey', value: { kind: 'hello' }, center: true }];
		const edges: [string, string][] = [];
		for (const group of filed.groups) {
			if (!group.items.length) continue;
			const key = `topic:${group.branch.topic}`;
			items.push({ key, value: { kind: 'topic', topic: group.branch.topic, children: group.branch.children } });
			edges.push(['casey', key]);
			for (const post of group.items) {
				items.push({ key: post.filePath, value: { key: post.filePath, kind: post.type === 'article' ? 'article' : 'note', post } });
				edges.push([key, post.filePath]);
			}
		}
		for (const post of filed.rest) {
			items.push({ key: post.filePath, value: { key: post.filePath, kind: post.type === 'article' ? 'article' : 'note', post } });
			edges.push(['casey', post.filePath]);
		}
		for (const kind of ['card', 'currently', 'exploring', 'photo'] as const) {
			items.push({ key: kind, value: { key: kind, kind } });
			edges.push(['casey', kind]);
		}
		return { items, edges };
	});

	const today = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

	// Small leans that never repeat next to each other, the same on every visit.
	const TILTS = [-1.4, 0.9, -0.4, 1.6, -1, 0.5, 1.2, -0.7, 0.3, -1.6, 1, -0.3, 0.7, -1.1, 1.4];
</script>

<svelte:head>
	<title>👋 Hi, I'm Casey Gollan! ({layout.label})</title>
	<meta name="robots" content="noindex" />
	<meta name="theme-color" content="#0000ff" />
</svelte:head>

<Nav currentPage="home" />
<Corner as="nav" side="start" aria-label="Layouts">
	<SegmentedPill size="md" tone="quiet" compact segments={[{ label: layout.label, href: layout.href, icon: layout.icon, current: true, menu: layouts, menuActive: layout.value }]} />
</Corner>
<SoundToggle />

{#snippet hello()}<div class="hello"><HomeTextLive source={data.homeText} /></div>{/snippet}
{#snippet graph()}<GraphHero size="tile" ownPosts={data.ownPosts} intro={home.about.intro} editable={home.editable} onsave={(text) => home.save({ intro: text })} />{/snippet}
{#snippet about(show: ('currently' | 'exploring' | 'card')[], stacked = true)}<div class="about"><HomeAbout about={home.about} html={home.html} editable={home.editable} save={home.save} {show} {stacked} /></div>{/snippet}
{#snippet sisu()}<img src="/sisu.gif" alt="Monument to Finnish Sisu. Rocks are arranged into a large mound at the edge of a grassy plateau, overlooking fields, forests, and lakes, under a bright cloudy sky." class="sisu" />{/snippet}

{#snippet piece(p: Piece, tilt: number)}
	{#if p.kind === 'article' && p.post}
		<HomeTile {tilt} more={p.lead ? { label: 'Writing', href: '/type/articles/' } : undefined}><PostCard post={p.post} compact={!p.lead} showType={false} /></HomeTile>
	{:else if p.kind === 'note' && p.post}
		<HomeTile {tilt} tone="bare" capped><NoteCard post={p.post} fill thumbs counts label /></HomeTile>
	{:else if p.kind === 'graph'}
		<HomeTile {tilt} flush class="w-graph">{@render graph()}</HomeTile>
	{:else if p.kind === 'card'}
		<HomeTile {tilt} tone="blue">{@render about(['card'])}</HomeTile>
	{:else if p.kind === 'currently'}
		<HomeTile {tilt} id="currently">{@render about(['currently'])}</HomeTile>
	{:else if p.kind === 'exploring'}
		<HomeTile {tilt} id="exploring" tone="blue">{@render about(['exploring'])}</HomeTile>
	{:else if p.kind === 'photo'}
		<HomeTile {tilt} flush>{@render sisu()}</HomeTile>
	{/if}
{/snippet}

{#if data.variant === 'atlas'}
	<!-- The graph as the page's map: it stays beside the page, and the page is sorted into its topics. -->
	<main class="page atlas">
		<header class="a-hello">{@render hello()}</header>
		<aside class="a-map">
			<div class="a-graph">
				<GraphHero size="tile" ownPosts={data.ownPosts} intro={home.about.intro} editable={home.editable} onsave={(text) => home.save({ intro: text })} ontopic={goToTopic} focus={reading} />
			</div>
		</aside>
		<div class="a-sections" use:spy>
			<section class="a-section" data-topic="Casey" id="topic-casey">
				<div class="a-about">
					{@render about(['card'])}
					{@render about(['currently', 'exploring'])}
				</div>
			</section>
			{#each filed.groups as group (group.branch.topic)}
				{#if group.items.length}
					<section class="a-section" data-topic={group.branch.topic} id={slug(group.branch.topic)}>
						<h2 class="a-topic">{group.branch.topic}</h2>
						<p class="a-children">{#each group.branch.children as child (child)}<button type="button" class="a-child" onclick={() => (reading = child)}>{child}</button>{/each}</p>
						<div class="a-posts">
							{#each group.items as post (post.filePath)}
								{#if post.type === 'article'}<PostCard {post} compact showType={false} />{:else}<HomeTile tone="bare" capped><NoteCard {post} fill thumbs counts label /></HomeTile>{/if}
							{/each}
						</div>
					</section>
				{/if}
			{/each}
			{#if filed.rest.length}
				<section class="a-section" data-topic="Casey">
					<h2 class="a-topic a-topic--quiet">Elsewhere</h2>
					<div class="a-posts">
						{#each filed.rest as post (post.filePath)}
							{#if post.type === 'article'}<PostCard {post} compact showType={false} />{:else}<HomeTile tone="bare" capped><NoteCard {post} fill thumbs counts label /></HomeTile>{/if}
						{/each}
					</div>
				</section>
			{/if}
			{@render sisu()}
		</div>
	</main>
{:else if data.variant === 'web'}
	<!-- The page drawn as the graph: Casey in the middle, topics around, each post hanging off what it's about. -->
	<main class="page web">
		<ContentGraph items={web.items} edges={web.edges} label="Casey’s graph">
			{#snippet item(node)}
				{#if node.kind === 'hello'}
					<div class="g-hello">{@render hello()}</div>
				{:else if node.kind === 'topic'}
					<span class="g-topic">{node.topic}</span>
				{:else}
					<div class="g-node g-node--{node.kind}">{@render piece(node, 0)}</div>
				{/if}
			{/snippet}
		</ContentGraph>
	</main>
{:else if data.variant === 'paper'}
	<!-- A front page: the hello across the top, writing and notes down the main column, who Casey is down the side. -->
	<main class="page paper">
		<header class="p-hello">{@render hello()}</header>
		<div class="p-main">
			{#if lead}<PostCard post={lead} featured showType={false} />{/if}
			<div class="p-others">
				{#each others as post (post.filePath)}<PostCard {post} compact showType={false} />{/each}
			</div>
			<p class="p-more"><a href="/type/articles/">Writing ↗</a> <a href="/type/notes/">Notes ↗</a></p>
			<div class="p-notes">
				{#each data.noteCards as post (post.filePath)}<div class="p-note"><HomeTile tone="bare" capped><NoteCard {post} fill thumbs counts label /></HomeTile></div>{/each}
			</div>
		</div>
		<aside class="p-rail">
			{@render about(['card'])}
			<div class="p-graph">{@render graph()}</div>
			{@render about(['currently', 'exploring'])}
			{@render sisu()}
		</aside>
	</main>
{:else if data.variant === 'board'}
	<!-- Everything pinned up on one wall, each piece leaning a little, straightening when pointed at. -->
	<main class="page board">
		<div class="w-hello">{@render hello()}</div>
		<MasonryGrid items={pieces} key={(piece) => piece.key} minColumnWidth="19rem" minColumnWidthNarrow="100%" label="Casey’s wall">
			{#snippet item(p, i)}
				{@const tilt = TILTS[i % TILTS.length]}
				<div class="w-piece">{@render piece(p, tilt)}</div>
			{/snippet}
		</MasonryGrid>
	</main>
{:else if data.variant === 'broadsheet'}
	<!-- A newspaper: the hello as the masthead, a dateline, then columns of writing, notes as briefs, and who Casey is, with rules between. -->
	<main class="page sheet">
		<header class="s-mast">
			{@render hello()}
			<p class="s-dateline"><span>{today}</span><span>New York City</span><a href="/posts/">Posts ↗</a></p>
		</header>
		<div class="s-col s-lead">
			{#if lead}<PostCard post={lead} featured showType={false} />{/if}
			<div class="s-graph">{@render graph()}</div>
		</div>
		<div class="s-col">
			{#each others as post, i (post.filePath)}
				{#if i > 0}<Divider />{/if}
				<PostCard {post} compact showType={false} />
			{/each}
			<Divider />
			{@render about(['currently'])}
		</div>
		<div class="s-col s-briefs">
			{#each data.noteCards as post (post.filePath)}<HomeTile tone="bare" capped><NoteCard {post} fill byline={false} counts label /></HomeTile>{/each}
		</div>
		<div class="s-col">
			{@render about(['card'])}
			{@render sisu()}
			{@render about(['exploring'])}
		</div>
	</main>
{:else if data.variant === 'scatter'}
	<!-- Everything dropped on a table, overlapping, to be pushed around. -->
	<main class="page scatter">
		<div class="w-hello">{@render hello()}</div>
		<PinBoard pins={scatter} height={132} label="Casey’s table">
			{#snippet item(p, pin)}{@render piece(p, 0)}{/snippet}
		</PinBoard>
	</main>
{:else}
	<!-- One reading column down the middle, with notes and who Casey is pinned into the margins on either side. -->
	<main class="page margins">
		<header class="m-hello">{@render hello()}</header>
		<aside class="m-left">
			{#each data.noteCards as post, i (post.filePath)}
				<div class="m-pin" style:--nudge="{i % 2 ? 2 : -1}rem"><HomeTile tilt={TILTS[i]} tone="bare" capped><NoteCard {post} fill thumbs counts label /></HomeTile></div>
			{/each}
		</aside>
		<div class="m-column">
			{#if lead}<PostCard post={lead} featured showType={false} />{/if}
			{#each others as post (post.filePath)}<Divider /><PostCard {post} compact showType={false} />{/each}
			<Divider />
			{@render about(['currently', 'exploring'])}
		</div>
		<aside class="m-right">
			<div class="m-pin" style:--nudge="-2rem"><HomeTile tilt={2} tone="blue">{@render about(['card'])}</HomeTile></div>
			<div class="m-pin m-graph" style:--nudge="1rem"><HomeTile tilt={-1.4} flush>{@render graph()}</HomeTile></div>
			<div class="m-pin" style:--nudge="-1rem"><HomeTile tilt={2.6} flush>{@render sisu()}</HomeTile></div>
		</aside>
	</main>
{/if}

<style>
	.page {
		box-sizing: border-box;
		max-width: var(--content-max-width);
		margin: 0 auto;
		padding: calc(var(--nav-lane) + var(--space-6)) var(--spacing-md) var(--space-7);
		font-size: var(--fs-base);
	}

	.hello {
		font-size: clamp(2rem, 4.6vw, 4.25rem);
		font-weight: var(--fw-regular);
		line-height: 1.15;
		letter-spacing: var(--tracking-tight);
	}

	.about {
		font-size: var(--fs-md);
		font-weight: var(--fw-light);
		line-height: 1.55;
		text-wrap: pretty;
	}

	.sisu {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	/* Paper */
	.paper {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 22rem;
		grid-template-areas: 'hello hello' 'main rail';
		column-gap: calc(var(--spacing-lg) * 1.25);
		row-gap: var(--space-6);
	}

	.p-hello {
		grid-area: hello;
		padding-bottom: var(--space-5);
		border-bottom: 1px solid var(--border);
	}

	.p-main {
		grid-area: main;
		display: grid;
		gap: var(--space-5);
		align-content: start;
	}

	.p-others {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-5);
		padding-top: var(--space-4);
		border-top: 1px solid var(--border-subtle);
	}

	.p-more {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-4);
		margin: 0;
		font-size: var(--fs-xs);
	}

	.p-more a {
		color: var(--text-secondary);
		text-decoration: none;
	}

	.p-notes {
		columns: 2 18rem;
		column-gap: var(--space-4);
	}

	.p-note {
		break-inside: avoid;
	}

	.p-note {
		margin-bottom: var(--space-4);
	}

	.p-rail {
		grid-area: rail;
		display: grid;
		gap: var(--space-5);
		align-content: start;
		padding-left: calc(var(--spacing-lg) * 0.6);
		border-left: 1px solid var(--border);
	}

	.p-graph {
		height: 36rem;
		margin-inline: calc(var(--spacing-lg) * -0.6) 0;
		border-block: 1px solid var(--border);
	}

	.p-rail .about {
		font-size: var(--fs-sm);
	}

	.p-rail .sisu {
		border-radius: var(--radius-lg);
	}

	@media (max-width: 1000px) {
		.paper {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'hello' 'main' 'rail';
		}

		.p-others {
			grid-template-columns: minmax(0, 1fr);
		}

		.p-rail {
			padding-left: 0;
			border-left: 0;
		}

		.p-graph {
			margin-inline: 0;
		}
	}

	/* Board */
	.w-hello {
		max-width: 60rem;
		margin-bottom: var(--space-6);
	}

	.board :global(.masonry) {
		--masonry-gap: var(--space-5);
	}

	.w-piece {
		padding: var(--space-1);
	}

	.board :global(.w-graph) {
		height: 36rem;
	}
	.board .about,
	.scatter .about,
	.m-right .about {
		font-size: var(--fs-sm);
	}

	.scatter :global(.w-graph) {
		height: 30rem;
	}

	/* Broadsheet */
	.sheet {
		display: grid;
		grid-template-columns: minmax(0, 1.8fr) minmax(0, 1.25fr) minmax(0, 1fr) minmax(0, 1fr);
		align-items: start;
	}

	.s-mast {
		grid-column: 1 / -1;
		margin-bottom: var(--space-5);
		padding-block: var(--space-4) 0;
		border-top: 4px double var(--border-strong);
		text-align: center;
	}

	.s-mast .hello {
		font-size: clamp(2.5rem, 7vw, 6.5rem);
	}

	.s-dateline {
		display: flex;
		justify-content: space-between;
		margin: var(--space-4) 0 0;
		padding-block: var(--space-2);
		border-block: 1px solid var(--border-strong);
		font-size: var(--fs-xs);
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.s-dateline a {
		color: inherit;
		text-decoration: none;
	}

	.s-col {
		display: grid;
		gap: var(--space-4);
		min-width: 0;
		padding-inline: var(--space-5);
		border-left: 1px solid var(--border);
	}

	.s-col .about {
		font-size: var(--fs-sm);
	}

	.s-lead {
		padding-left: 0;
		border-left: 0;
	}

	.s-graph {
		height: 36rem;
		border-block: 1px solid var(--border);
	}

	.s-briefs :global(.social-card) {
		border-width: 0 0 1px;
		border-radius: 0;
		padding-inline: 0;
	}

	.s-col :global(.sisu) {
		filter: grayscale(1) contrast(1.1);
	}

	@media (max-width: 1100px) {
		.sheet {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.s-lead {
			grid-column: 1 / -1;
		}

		.s-col:nth-child(3) {
			padding-left: 0;
			border-left: 0;
		}
	}

	@media (max-width: 700px) {
		.sheet {
			grid-template-columns: minmax(0, 1fr);
		}

		.s-col {
			padding-inline: 0;
			border-left: 0;
		}

		.s-dateline span:nth-child(2) {
			display: none;
		}
	}

	/* Margins */
	.margins {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 40rem) minmax(0, 1fr);
		grid-template-areas: 'left hello right' 'left column right';
		column-gap: var(--space-6);
		align-items: start;
	}

	.m-hello {
		grid-area: hello;
		margin-bottom: var(--space-6);
		text-align: center;
	}

	.m-column {
		grid-area: column;
		display: grid;
		gap: var(--space-5);
		min-width: 0;
	}

	.m-left {
		grid-area: left;
	}

	.m-right {
		grid-area: right;
	}

	.m-left,
	.m-right {
		display: grid;
		gap: var(--space-6);
		min-width: 0;
		padding-top: var(--space-7);
	}

	.m-pin {
		translate: var(--nudge) 0;
	}

	.m-graph {
		height: 30rem;
	}

	.m-graph > :global(.home-tile) {
		height: 100%;
	}

	@media (max-width: 1100px) {
		.margins {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			grid-template-areas: 'hello hello' 'column column' 'left right';
		}

		.m-pin {
			translate: none;
		}
	}

	@media (max-width: 700px) {
		.margins {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'hello' 'column' 'right' 'left';
		}
	}
	/* The graph sets its own height where it stacks over the bio. */
	@media (max-width: 900px) {
		.s-graph,
		.p-graph,
		.m-graph,
		.board :global(.w-graph),
		.scatter :global(.w-graph) {
			height: auto;
		}
	}
	/* Atlas */
	.atlas {
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
		grid-template-areas: 'hello hello' 'map sections';
		column-gap: var(--space-6);
		align-items: start;
	}

	.a-hello {
		grid-area: hello;
		margin-bottom: var(--space-5);
	}

	.a-map {
		grid-area: map;
		position: sticky;
		top: calc(var(--nav-lane) + var(--space-3));
	}

	.a-graph {
		height: calc(100dvh - var(--nav-lane) - var(--space-6));
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		overflow: hidden;
	}

	.a-sections {
		grid-area: sections;
		display: grid;
		gap: var(--space-7);
		min-width: 0;
	}

	.a-section {
		scroll-margin-top: calc(var(--nav-lane) + var(--space-4));
	}

	.a-topic {
		display: inline-block;
		margin: 0 0 var(--space-2);
		padding: 0 0.15em;
		background: var(--accent);
		font-size: var(--fs-3xl);
		font-weight: var(--fw-regular);
		letter-spacing: var(--tracking-tight);
		line-height: 1.15;
	}

	.a-topic--quiet {
		background: none;
		padding: 0;
	}

	.a-children {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
		margin: 0 0 var(--space-4);
	}

	.a-child {
		padding: 0;
		border: 0;
		background: none;
		color: var(--text-secondary);
		font: inherit;
		font-size: var(--fs-sm);
		cursor: pointer;
	}

	.a-child:hover {
		color: var(--text-primary);
	}

	.a-posts {
		columns: 2 18rem;
		column-gap: var(--space-5);
	}

	.a-posts > :global(*) {
		break-inside: avoid;
		margin-bottom: var(--space-5);
	}

	.a-about {
		display: grid;
		gap: var(--space-5);
	}

	.atlas .about {
		font-size: var(--fs-sm);
	}

	.a-sections .sisu {
		border-radius: var(--radius-lg);
	}

	@media (max-width: 900px) {
		.atlas {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'hello' 'map' 'sections';
		}

		.a-map {
			position: static;
			margin-bottom: var(--space-6);
		}

		.a-graph {
			height: auto;
		}
	}

	/* Web */
	.web {
		max-width: none;
	}

	.g-hello {
		max-width: 34rem;
		padding: var(--space-4) var(--space-5);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-lg);
		background: var(--bg-primary);
	}

	.g-hello .hello {
		font-size: clamp(2rem, 3.4vw, 3.25rem);
	}

	.g-topic {
		display: block;
		padding: 0.1em 0.35em;
		background: var(--accent);
		color: var(--text-primary);
		font-size: var(--fs-2xl);
		letter-spacing: var(--tracking-tight);
		text-decoration: none;
		white-space: nowrap;
	}

	.g-node {
		width: 20rem;
	}

	.g-node--note {
		width: 19rem;
	}

	.g-node--exploring {
		width: 26rem;
	}

	.g-node--photo {
		width: 16rem;
	}

	.web .about {
		font-size: var(--fs-sm);
	}

	@media (max-width: 700px) {
		.g-node,
		.g-hello {
			width: auto;
			max-width: none;
		}

		.g-topic {
			justify-self: start;
		}
	}
</style>
