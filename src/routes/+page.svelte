<script lang="ts">
	import { onMount } from 'svelte';
	import Nav from '$lib/components/Nav.svelte';
	import SoundToggle from '$lib/components/SoundToggle.svelte';
	import GraphHero from '$lib/components/home/GraphHero.svelte';
	import HomeAbout from '$lib/components/home/HomeAbout.svelte';
	import HomeTextLive from '$lib/components/home/HomeTextLive.svelte';
	import { NoteCard, PostCard } from '$lib/components/posts';
	import { Button, Corner, Divider, SegmentedPill } from '$lib/components/ui';
	import { liveHomeAbout } from '$lib/home-about-client.svelte';
	import { homeJsonLd, jsonLdScript } from '$lib/json-ld';
	import { usePageCommands } from '$lib/page-commands.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	// The top-left chip names the section in view and jumps between them.
	const sections = [
		{ value: 'top', label: 'Casey Gollan', href: '#top', icon: '👋' },
		{ value: 'currently', label: 'Currently', href: '#currently', icon: '📍' },
		{ value: 'exploring', label: 'Exploring', href: '#exploring', icon: '🧭' }
	];
	let section = $state(sections[0]);
	// The same sections in the command palette.
	usePageCommands(() => [{ label: 'On this page', items: sections.map(({ href, label, icon }) => ({ value: `go:${href}`, label, icon })) }]);

	// Casey's own words on this page, with their pencils for the signed-in owner.
	const home = liveHomeAbout(() => data.about, () => data.aboutHtml);

	onMount(() => {
		void home.load();
		loadAnalyticsWhenIdle();
		let frame = 0;
		// The section in view is the last one whose top has passed a third of the way down the window,
		// or the last of all at the end of the page. Sections that sit side by side pass together:
		// the one just chosen from the menu wins, otherwise the first.
		const update = () => {
			frame = 0;
			const line = window.innerHeight / 3;
			const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
			const tops = sections.map((item) => document.getElementById(item.value)?.getBoundingClientRect().top ?? Infinity);
			let found = atEnd ? sections.length - 1 : 0;
			if (!atEnd) tops.forEach((top, i) => { if (top <= line) found = i; });
			const row = sections.filter((_, i) => Math.abs(tops[i] - tops[found]) < 8);
			section = row.find((item) => item.href === location.hash) ?? row[0];
		};
		const onScroll = () => { frame ||= requestAnimationFrame(update); };
		update();
		window.addEventListener('scroll', onScroll, { passive: true, capture: true });
		window.addEventListener('resize', onScroll);
		window.addEventListener('hashchange', onScroll);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('scroll', onScroll, { capture: true });
			window.removeEventListener('resize', onScroll);
			window.removeEventListener('hashchange', onScroll);
		};
	});

	/**
	 * Google Analytics, once the page has loaded and gone quiet: gtag.js is a big script that would
	 * otherwise run while a phone is still drawing the page.
	 */
	function loadAnalyticsWhenIdle() {
		// Once a visit, as the tag in the page's head was before.
		if ('gtag' in window) return;
		const start = () => {
			const w = window as unknown as { dataLayer: unknown[]; gtag: (...args: unknown[]) => void };
			w.dataLayer = w.dataLayer || [];
			w.gtag = function () { w.dataLayer.push(arguments); };
			w.gtag('js', new Date());
			w.gtag('config', 'G-YX0XVKSRCH');
			const tag = document.createElement('script');
			tag.async = true;
			tag.src = 'https://www.googletagmanager.com/gtag/js?id=G-YX0XVKSRCH';
			document.head.appendChild(tag);
		};
		const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(start, { timeout: 5000 }) : setTimeout(start, 2000));
		if (document.readyState === 'complete') idle();
		else addEventListener('load', idle, { once: true });
	}
</script>

<svelte:head>
	<title>👋 Hi, I'm Casey Gollan!</title>
	{@html jsonLdScript(homeJsonLd())}
	<meta name="description" content="Senior Manager of Engineering at IBM, building AI productivity platforms. Previously co-founded the School for Poetic Computation." />
	<meta property="og:title" content="👋 Hi, I'm Casey Gollan!" />
	<meta property="og:type" content="website" />
	<meta property="og:url" content="https://caseyagollan.com" />
	<meta property="og:image" content="https://caseyagollan.com/sisu.gif" />
	<meta name="theme-color" content="#0000ff" />
	<link rel="feed" href="/posts/" type="text/html" title="All Posts" />
</svelte:head>

<Nav currentPage="home" />
<!-- The same top-left title every other page pins, so the corner reads alike across the site. -->
<Corner as="nav" side="start" aria-label="On this page">
	<SegmentedPill size="md" tone="quiet" compact segments={[{ label: section.label, href: '#top', icon: section.icon, current: true, menu: sections, menuActive: section.value }]} />
</Corner>
<SoundToggle />

{#snippet more(title: string, href: string)}
	<p class="more"><Button size="sm" variant="quiet" {href}>{title} <span aria-hidden="true">↗</span></Button></p>
{/snippet}

<!-- A front page: the newest article large with other recent ones beside it, notes in one row, the graph with the bio that rewrites itself, then Currently and Exploring side by side and the h-card. -->
<section class="band band--top" id="top"><div class="hello"><HomeTextLive source={data.homeText} /></div></section>
<section class="band band--tight">
	{@render more('Writing', '/type/articles/')}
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
	{@render more('Notes', '/type/notes/')}
	<div class="note-row">
		{#each data.noteCards as post (post.filePath)}<NoteCard {post} thumbs counts label />{/each}
	</div>
</section>
<GraphHero size="band" ownPosts={data.ownPosts} intro={home.about.intro} editable={home.editable} onsave={(text) => home.save({ intro: text })} />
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

	.more {
		display: flex;
		justify-content: flex-end;
		margin: 0 0 var(--space-2);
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
