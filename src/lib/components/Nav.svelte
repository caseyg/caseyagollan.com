<script lang="ts">
	import { siteSearch } from '$lib/page-commands.svelte';
	import Search from './Search.svelte';
	import SitePalette from './SitePalette.svelte';
	import { Corner, SegmentedPill } from '$lib/components/ui';
	import { onMount } from 'svelte';
	import { ownerSignedIn } from '$lib/owner';
	import { visibleSections, type Section } from '$lib/site-sections';

	let {
		currentPage,
		onSearchResultClick,
		condensed: forceCondensed = false,
		owner: knownOwner = false
	}: {
		/** The section being viewed; its segment is marked. Omit on pages outside all of them. */
		currentPage?: Section;
		onSearchResultClick?: (url: URL) => boolean;
		/** Always show the condensed menu, as the nav does by itself when a page's trail needs the room. */
		condensed?: boolean;
		/** Show the owner's segments without asking the server, for a page that already knows. */
		owner?: boolean;
	} = $props();

	let search: Search | undefined = $state();
	// A page can ask for search on a word (`siteSearch`); the ask is taken once, as a plain copy, since the search worker can't be sent a state proxy.
	$effect(() => {
		const ask = $state.snapshot(siteSearch.ask);
		if (!ask || !search) return;
		siteSearch.ask = undefined;
		void search.openWith(ask.query, ask.filters);
	});
	// Set by the corner when the full row would leave a page's trail too little room, as on a phone.
	let crowded = $state(false);
	// Until the corner has measured itself both rows are in the page, and CSS shows the one that fits (`firstPaint`).
	let settled = $state(false);
	const condensed = $derived(forceCondensed || crowded);
	// Owner-only sections and the account button appear once the owner's session is confirmed.
	let signedIn = $state(false);
	onMount(() => { ownerSignedIn().then((answer) => (signedIn = answer)); });
	const owner = $derived(knownOwner || signedIn);
	const sections = $derived(visibleSections(owner));
	// The owner's account closes the places, an emoji alone like Search after it. It is not a section.
	const account = $derived([{ href: '/account', label: 'Account', icon: '👤', iconOnly: true, room: !owner }]);
	const segments = $derived([...sections.map(({ id, ...section }) => ({ ...section, current: currentPage === id })), ...account]);

	// Condensed, the sections fold into one menu that names the section being viewed.
	const current = $derived(sections.find(({ id }) => id === currentPage));
	const menu = $derived([
		{
			label: current?.label ?? 'Menu',
			icon: current?.icon,
			current: Boolean(current),
			menuAlign: 'end' as const,
			menuActive: currentPage ?? '',
			menu: sections.map(({ id, href, label, icon }) => ({ value: id, href, label, icon }))
		},
		...account
	]);
</script>

<!--
	The ground behind the top bar where it sits over the page. A real element, not a pseudo-element:
	iOS Safari tints the status bar from a fixed element at the top edge, and ignores generated content.
-->
<div class="top-band" aria-hidden="true"></div>

<Corner as="nav" side="end" class="site-nav" aria-label="Site" bind:crowded bind:settled>
	<div class="group">
		{#if condensed || !settled}
			<span class="row" class:when-crowded={!settled && !forceCondensed}><SegmentedPill segments={menu} size="md" attached /></span>
		{/if}
		{#if !condensed}
			<span class="row" class:when-roomy={!settled}><SegmentedPill {segments} size="md" compact attached /></span>
		{/if}
		<!-- Search is an action, not a place, so it closes the row in the corner itself. -->
		<Search bind:this={search} onResultClick={onSearchResultClick} />
	</div>
</Corner>

<SitePalette onSearch={(query) => search?.openWith(query)} />

<style>
	.group {
		display: flex;
	}

	.row {
		display: flex;
	}

	/* `data-measure` is set for a moment while the corner reads its full width (see Corner). */
	:global(:root:not([data-nav-crowded])) .when-crowded,
	:global([data-measure]) .when-crowded,
	:global(:root[data-nav-crowded] .corner:not([data-measure])) .when-roomy {
		display: none;
	}

	.top-band {
		display: none;
	}

	@media (max-width: 1360px) {
		:global(body:has(.page)) .top-band {
			display: block;
			position: fixed;
			inset: 0 0 auto;
			z-index: calc(var(--z-sticky) + 1);
			height: var(--sticky-top);
			background: var(--bg-primary);
		}

		/* Content that overscrolls, or that iOS draws under the status bar, stays covered too. */
		.top-band::before {
			content: '';
			position: absolute;
			inset: auto 0 100%;
			height: 100vh;
			background: inherit;
		}
	}
</style>
