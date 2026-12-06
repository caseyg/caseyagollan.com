<script lang="ts">
	import { onMount } from 'svelte';
	import Nav from '$lib/components/Nav.svelte';
	import GraphHero from '$lib/components/home/GraphHero.svelte';
	import HomeAbout from '$lib/components/home/HomeAbout.svelte';
	import HomeTextLive from '$lib/components/home/HomeTextLive.svelte';
	import { PostCard } from '$lib/components/posts';
	import NoteCard from '$lib/components/posts/NoteCard.svelte';
	import { Button, Corner, Divider, SegmentedPill } from '$lib/components/ui';
	import { liveHomeAbout } from '$lib/home-about-client.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	// The same sections the homepage's corner lists.
	const menu = [
		{ value: 'top', label: 'Casey Gollan', href: '#top', icon: '👋' },
		{ value: 'currently', label: 'Currently', href: '#currently', icon: '📍' },
		{ value: 'exploring', label: 'Exploring', href: '#exploring', icon: '🧭' }
	];
	// Casey's own words on this page, with their pencils for the signed-in owner.
	const home = liveHomeAbout(() => data.about, () => data.aboutHtml);
	onMount(() => void home.load());
</script>

<svelte:head>
	<title>Front page - Casey Gollan</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<Nav currentPage="home" />
<Corner as="nav" side="start" aria-label="On this page">
	<SegmentedPill size="md" tone="quiet" compact segments={[{ label: menu[0].label, href: '#top', icon: menu[0].icon, current: true, menu, menuActive: 'top' }]} />
</Corner>

{#snippet heading(title: string, href: string, more: string)}
	<header class="heading">
		<h2>{title}</h2>
		<Button size="sm" variant="quiet" {href}>{more}</Button>
	</header>
{/snippet}

	<!-- A front page: the newest article large with other recent ones beside it, notes in one row, the graph with the bio that rewrites itself, then Currently and Exploring side by side and the h-card. -->
	<section class="band band--top" id="top"><div class="hello"><HomeTextLive source={data.homeText} /></div></section>
	<section class="band band--tight">
		{@render heading('Writing', '/type/articles/', 'All writing')}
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
			{#each data.noteCards as post (post.filePath)}<NoteCard {post} thumbs counts />{/each}
		</div>
	</section>
	<GraphHero size="band" intro={home.about.intro} editable={home.editable} onsave={(text) => home.save({ intro: text })} />
	<section class="band band--tight about">
		<HomeAbout about={home.about} html={home.html} editable={home.editable} save={home.save} />
	</section>
	<img src="/sisu.gif" alt="Monument to Finnish Sisu. Rocks are arranged into a large mound at the edge of a grassy plateau, overlooking fields, forests, and lakes, under a bright cloudy sky." class="sisu" />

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

	.hello {
		font-size: clamp(2rem, 5.2vw, 4.5rem);
		font-weight: var(--fw-regular);
		line-height: 1.15;
		letter-spacing: var(--tracking-tight);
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

	.about {
		font-size: var(--fs-md);
		font-weight: var(--fw-light);
		line-height: 1.6;
		text-wrap: pretty;
	}

	/* Front page */
	.front {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		gap: calc(var(--spacing-lg) * 1.5);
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

	.sisu {
		display: block;
		width: 50vw;
		max-width: var(--content-max-width);
		margin: var(--spacing-lg) auto;
		padding: 0 var(--spacing-md);
	}

	@media (max-width: 900px) {
		.front {
			grid-template-columns: 1fr;
		}

		.sisu {
			width: 100%;
		}
	}
</style>
