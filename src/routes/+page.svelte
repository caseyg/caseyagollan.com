<script lang="ts">
	import { onMount } from 'svelte';
	import Nav from '$lib/components/Nav.svelte';
	import SoundToggle from '$lib/components/SoundToggle.svelte';
	import GraphHero from '$lib/components/home/GraphHero.svelte';
	import HomeAbout from '$lib/components/home/HomeAbout.svelte';
	import HomeTextLive from '$lib/components/home/HomeTextLive.svelte';
	import HomeTile from '$lib/components/home/HomeTile.svelte';
	import { NoteCard, PostCard } from '$lib/components/posts';
	import { Corner, SegmentedPill } from '$lib/components/ui';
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

	const lead = $derived(data.articleCards[0]);
	const others = $derived(data.articleCards.slice(1));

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

{#snippet about(show: ('currently' | 'exploring' | 'card')[])}<div class="about"><HomeAbout about={home.about} html={home.html} editable={home.editable} save={home.save} {show} stacked /></div>{/snippet}

<!-- A front page: the hello across the top, writing and notes down the main column, who Casey is down the side (the h-card, the graph with the bio that rewrites itself, Currently, Exploring, the Sisu picture). -->
<main class="page" id="top">
	<header class="hello"><HomeTextLive source={data.homeText} /></header>
	<div class="main">
		{#if lead}<PostCard post={lead} featured showType={false} />{/if}
		<div class="others">
			{#each others as post (post.filePath)}<PostCard {post} compact showType={false} />{/each}
		</div>
		<p class="more"><a href="/type/articles/">Writing ↗</a> <a href="/type/notes/">Notes ↗</a></p>
		<div class="notes">
			{#each data.noteCards as post (post.filePath)}<div class="note"><HomeTile tone="bare" capped><NoteCard {post} fill thumbs counts label /></HomeTile></div>{/each}
		</div>
	</div>
	<aside class="rail">
		{@render about(['card'])}
		<div class="graph">
			<GraphHero size="tile" ownPosts={data.ownPosts} intro={home.about.intro} editable={home.editable} onsave={(text) => home.save({ intro: text })} />
		</div>
		{@render about(['currently', 'exploring'])}
		<img src="/sisu.gif" alt="Monument to Finnish Sisu. Rocks are arranged into a large mound at the edge of a grassy plateau, overlooking fields, forests, and lakes, under a bright cloudy sky." class="sisu" />
	</aside>
</main>

<style>
	.page {
		box-sizing: border-box;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 22rem;
		grid-template-areas: 'hello hello' 'main rail';
		column-gap: calc(var(--spacing-lg) * 1.25);
		row-gap: var(--space-6);
		max-width: var(--content-max-width);
		margin: 0 auto;
		padding: calc(var(--nav-lane) + var(--space-6)) var(--spacing-md) var(--space-7);
		font-size: var(--fs-base);
	}

	.hello {
		grid-area: hello;
		padding-bottom: var(--space-5);
		border-bottom: 1px solid var(--border);
		font-size: clamp(2rem, 4.6vw, 4.25rem);
		font-weight: var(--fw-regular);
		line-height: 1.15;
		letter-spacing: var(--tracking-tight);
	}

	.main {
		grid-area: main;
		display: grid;
		gap: var(--space-5);
		align-content: start;
		min-width: 0;
	}

	.others {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-5);
		padding-top: var(--space-4);
		border-top: 1px solid var(--border-subtle);
	}

	.more {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-4);
		margin: 0;
		font-size: var(--fs-xs);
	}

	.more a {
		color: var(--text-secondary);
		text-decoration: none;
	}

	.more a:hover {
		color: var(--text-primary);
	}

	.notes {
		columns: 2 18rem;
		column-gap: var(--space-4);
	}

	.note {
		break-inside: avoid;
		margin-bottom: var(--space-4);
	}

	.rail {
		grid-area: rail;
		display: grid;
		gap: var(--space-5);
		align-content: start;
		min-width: 0;
		padding-left: calc(var(--spacing-lg) * 0.6);
		border-left: 1px solid var(--border);
	}

	.about {
		font-size: var(--fs-sm);
		font-weight: var(--fw-light);
		line-height: 1.55;
		text-wrap: pretty;
	}

	.graph {
		height: 36rem;
		margin-left: calc(var(--spacing-lg) * -0.6);
		border-block: 1px solid var(--border);
	}

	.sisu {
		display: block;
		width: 100%;
		border-radius: var(--radius-lg);
	}

	@media (max-width: 1000px) {
		.page {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'hello' 'main' 'rail';
		}

		.others {
			grid-template-columns: minmax(0, 1fr);
		}

		.rail {
			padding-left: 0;
			border-left: 0;
		}

		.graph {
			margin-left: 0;
		}
	}

	/* The graph sets its own height where it stacks over the bio. */
	@media (max-width: 900px) {
		.graph {
			height: auto;
		}
	}
</style>
