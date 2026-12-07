<script lang="ts">
	import { onMount } from 'svelte';
	import Nav from '$lib/components/Nav.svelte';
	import SoundToggle from '$lib/components/SoundToggle.svelte';
	import GraphHero from '$lib/components/home/GraphHero.svelte';
	import HomeAbout from '$lib/components/home/HomeAbout.svelte';
	import HomeTextLive from '$lib/components/home/HomeTextLive.svelte';
	import HomeTile from '$lib/components/home/HomeTile.svelte';
	import { NoteCard, PostCard } from '$lib/components/posts';
	import { Corner, MasonryGrid, SegmentedPill } from '$lib/components/ui';
	import { liveHomeAbout } from '$lib/home-about-client.svelte';
	import type { Post } from '$lib/posts-types';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const layouts = [
		{ value: 'bento', label: 'Bento', href: '/home/options/bento/', icon: '🍱' },
		{ value: 'paper', label: 'Paper', href: '/home/options/paper/', icon: '📰' },
		{ value: 'board', label: 'Board', href: '/home/options/board/', icon: '📌' }
	];
	const layout = $derived(layouts.find((item) => item.value === data.variant) ?? layouts[0]);

	const home = liveHomeAbout(() => data.about, () => data.aboutHtml);
	onMount(() => void home.load());

	const lead = $derived(data.articleCards[0]);
	const others = $derived(data.articleCards.slice(1));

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

{#if data.variant === 'bento'}
	<!-- Every piece in one grid of tiles: the hello and the h-card on top, writing beside the graph, notes in a row, then Currently, Exploring and the picture. -->
	<main class="page bento">
		<div class="b-hello">{@render hello()}</div>
		<HomeTile area="card" tone="blue">{@render about(['card'])}</HomeTile>
		{#if lead}<HomeTile area="lead" more={{ label: 'Writing', href: '/type/articles/' }}><PostCard post={lead} featured showType={false} /></HomeTile>{/if}
		<HomeTile area="list" class="b-list">
			{#each others as post (post.filePath)}<PostCard {post} compact showType={false} />{/each}
		</HomeTile>
		<HomeTile area="graph" flush class="b-graph">{@render graph()}</HomeTile>
		<div class="b-notes">
			{#each data.noteCards as post (post.filePath)}<NoteCard {post} fill thumbs counts label />{/each}
			<a class="b-notes-more" href="/type/notes/">Notes <span aria-hidden="true">↗</span></a>
		</div>
		<HomeTile area="now" id="currently">{@render about(['currently'])}</HomeTile>
		<HomeTile area="exp" id="exploring">{@render about(['exploring'])}</HomeTile>
		<HomeTile area="photo" flush>{@render sisu()}</HomeTile>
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
{:else}
	<!-- Everything pinned up on one wall, each piece leaning a little, straightening when pointed at. -->
	<main class="page board">
		<div class="w-hello">{@render hello()}</div>
		<MasonryGrid items={pieces} key={(piece) => piece.key} minColumnWidth="19rem" minColumnWidthNarrow="100%" label="Casey’s wall">
			{#snippet item(piece, i)}
				{@const tilt = TILTS[i % TILTS.length]}
				<div class="w-piece">
					{#if piece.kind === 'article' && piece.post}
						<HomeTile {tilt} more={piece.lead ? { label: 'Writing', href: '/type/articles/' } : undefined}><PostCard post={piece.post} compact={!piece.lead} showType={false} /></HomeTile>
					{:else if piece.kind === 'note' && piece.post}
						<HomeTile {tilt} tone="bare" capped><NoteCard post={piece.post} fill thumbs counts label /></HomeTile>
					{:else if piece.kind === 'graph'}
						<HomeTile {tilt} flush class="w-graph">{@render graph()}</HomeTile>
					{:else if piece.kind === 'card'}
						<HomeTile {tilt} tone="blue">{@render about(['card'])}</HomeTile>
					{:else if piece.kind === 'currently'}
						<HomeTile {tilt} id="currently">{@render about(['currently'])}</HomeTile>
					{:else if piece.kind === 'exploring'}
						<HomeTile {tilt} id="exploring" tone="blue">{@render about(['exploring'])}</HomeTile>
					{:else if piece.kind === 'photo'}
						<HomeTile {tilt} flush>{@render sisu()}</HomeTile>
					{/if}
				</div>
			{/snippet}
		</MasonryGrid>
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

	/* Bento */
	.bento {
		display: grid;
		grid-template-columns: repeat(12, minmax(0, 1fr));
		grid-template-areas:
			'hello hello hello hello hello hello hello hello card card card card'
			'lead lead lead lead lead lead lead graph graph graph graph graph'
			'list list list list list list list list list list list list'
			'notes notes notes notes notes notes notes notes notes notes notes notes'
			'now now now now exp exp exp exp exp photo photo photo';
		gap: var(--space-4);
		align-items: stretch;
	}

	/* The graph takes the lead article's height rather than setting it. */
	.bento :global(.b-graph) {
		height: 0;
		min-height: 100%;
	}

	.bento :global(.b-list) {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-5);
	}

	.b-hello {
		grid-area: hello;
		align-self: center;
		padding-right: var(--space-5);
	}

	.b-notes {
		grid-area: notes;
		position: relative;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-4);
		height: 16rem;
	}

	.b-notes-more {
		position: absolute;
		right: var(--space-3);
		bottom: calc(100% + 2px);
		font-size: var(--fs-xs);
		line-height: 1;
		color: var(--text-secondary);
		text-decoration: none;
	}

	.bento .about,
	.board .about {
		font-size: var(--fs-sm);
	}

	@media (max-width: 1100px) {
		.bento {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			grid-template-areas: 'hello hello' 'card card' 'lead lead' 'list list' 'graph graph' 'notes notes' 'now exp' 'photo photo';
		}

		.b-notes {
			height: auto;
			grid-auto-flow: column;
			grid-template-columns: none;
			grid-auto-columns: minmax(17rem, 1fr);
			overflow-x: auto;
		}

		.b-notes > :global(*) {
			height: 16rem;
		}

		.bento :global(.b-graph) {
			height: 32rem;
			min-height: 0;
		}
	}

	@media (max-width: 700px) {
		/* The graph takes the lead article's height rather than setting it. */
	.bento :global(.b-graph) {
		height: 0;
		min-height: 100%;
	}

	.bento :global(.b-list) {
			grid-template-columns: minmax(0, 1fr);
		}

		.bento {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'hello' 'lead' 'list' 'notes' 'graph' 'now' 'exp' 'card' 'photo';
		}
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
</style>
