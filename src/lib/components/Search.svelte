<script lang="ts">
	import { onMount, mount, unmount, type ComponentProps } from 'svelte';
	import SearchResult from './SearchResult.svelte';
	import type { FoundPage } from '$lib/search-passages';
	import '@pagefind/component-ui/css';
	import { updateFilterDisplay } from '$lib/search-filter-display';
	import { lastSearch, rememberSearch, type SearchMemory } from '$lib/search-memory';
	import { SEARCH_QUERY_PARAM } from '$lib/opensearch';
	import { replaceState } from '$app/navigation';

	// Register browser-only custom elements after Svelte has hydrated the markup.
	let filterPane: HTMLElement;
	let root: HTMLElement;
	onMount(() => {
		// On a phone the overlay's close button takes the search button's place, so it needs its width.
		const sizeClose = () => {
			const trigger = root.querySelector<HTMLElement>('.pf-trigger-btn');
			if (trigger?.offsetWidth) root.style.setProperty('--search-button-width', `${trigger.offsetWidth}px`);
		};
		const triggerObserver = new ResizeObserver(sizeClose);
		triggerObserver.observe(root);
		sizeClose();
		// Keep the mobile pane compact while preserving the same visible filter groups.
		filterPane.setAttribute('open', window.matchMedia('(max-width: 640px)').matches ? '' : 'Type');
		// Pagefind owns the list of results; each one is the site's own component, taken down with its element.
		if (!customElements.get('search-result')) {
			customElements.define('search-result', class extends HTMLElement {
				props?: ResultProps;
				component?: ReturnType<typeof mount>;
				connectedCallback() {
					if (this.component || !this.props) return;
					this.component = mount(SearchResult, { target: this, props: this.props });
				}
				disconnectedCallback() {
					if (this.component) void unmount(this.component);
					this.component = undefined;
				}
			});
		}
		const filterObserver = new MutationObserver(() => updateFilterDisplay(filterPane));
		filterObserver.observe(filterPane, { childList: true, subtree: true });
		updateFilterDisplay(filterPane);
		// Pagefind's components are a big script, and nobody needs them until they search. Load them once the
		// page is idle, or straight away when a finger or the keyboard heads for search.
		const load = () => void loadPagefind();
		// A `?q=` link opens search right away.
		const linked = new URL(location.href).searchParams.has(SEARCH_QUERY_PARAM);
		if (linked) void loadPagefind().then(openFromUrl);
		const idle = linked ? 0 : window.requestIdleCallback ? window.requestIdleCallback(load, { timeout: 4000 }) : window.setTimeout(load, 2000);
		root.addEventListener('pointerdown', load, { once: true, capture: true });
		root.addEventListener('focusin', load, { once: true });
		// A press on the button or / before they are here opens search once they are.
		const early = () => { if (!customElements.get('pagefind-modal')) void openWith(); };
		const slash = (event: KeyboardEvent) => {
			if (event.key !== '/') return;
			load();
			const target = event.target instanceof HTMLElement ? event.target : null;
			if (event.metaKey || event.ctrlKey || event.altKey || target?.isContentEditable || target?.matches('input, textarea, select')) return;
			early();
		};
		const press = (event: MouseEvent) => { if (event.target instanceof Element && event.target.closest('.pf-trigger-btn')) early(); };
		root.addEventListener('click', press);
		document.addEventListener('keydown', slash, { capture: true });
		// Pagefind moves its modal outside the navigation markup.
		document.addEventListener('click', handleResultClick);
		document.addEventListener('click', keepOpenForNewTab, true);
		// Search closes on a press, Escape or the page's end; each is caught before it does, while the results still have a place.
		const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') remember(); };
		document.addEventListener('click', remember, true);
		document.addEventListener('keydown', escape, true);
		document.addEventListener('cancel', remember, true);
		window.addEventListener('pagehide', remember);
		return () => {
			if (window.cancelIdleCallback) window.cancelIdleCallback(idle); else window.clearTimeout(idle);
			document.removeEventListener('keydown', slash, { capture: true });
			document.removeEventListener('click', keepOpenForNewTab, true);
			document.removeEventListener('click', remember, true);
			document.removeEventListener('keydown', escape, true);
			document.removeEventListener('cancel', remember, true);
			window.removeEventListener('pagehide', remember);
			settle();
			filterObserver.disconnect();
			triggerObserver.disconnect();
			document.removeEventListener('click', handleResultClick);
		};
	});

	let { onResultClick }: { onResultClick?: (url: URL) => boolean } = $props();

	let pagefind: Promise<unknown> | undefined;
	/** Loads Pagefind's components, once. */
	const loadPagefind = () => (pagefind ??= import('@pagefind/component-ui').then(() => customElements.whenDefined('pagefind-modal')).then(() => { shapeSearches(); drawResults(); reopenLast(); }));

	type ResultProps = ComponentProps<typeof SearchResult>;
	/** Results showing all their passages, of the search in hand. */
	const unfolded = new Set<string>();
	/** Pagefind keeps one copy of a page and changes it with every search, so a result gets its own. */
	function drawResults() {
		const results = resultList();
		if (!results) return;
		results.resultTemplate = (page) => {
			const item = document.createElement('li');
			const result = document.createElement('search-result') as HTMLElement & { props?: ResultProps };
			result.props = { page: { ...page }, unfolded: unfolded.has(page.url), onunfold: () => unfolded.add(page.url) };
			item.appendChild(result);
			return item;
		};
	}

	type Filters = Record<string, string[] | { any: string[] }>;
	interface SearchInstance {
		/** Whether a search with no words lists every page its filters allow. */
		faceted: boolean;
		searchFilters: Record<string, string[]>;
		__searchID__: number;
		triggerSearchWithFilters(term: string, filters: Filters): void;
		__search__(term: string, filters: Filters): Promise<void>;
	}
	const instance = () => (filterPane as HTMLElement & { instance?: SearchInstance | null }).instance ?? undefined;
	/**
	 * With no words and nothing ticked there is nothing to list. Pagefind would list the whole site, and
	 * a list that long made every key typed take most of a second. So only a ticked filter searches
	 * without words.
	 *
	 * Pagefind wants every ticked value of a filter at once, and a page has one type, one year and one
	 * author, so two ticked years found nothing. For those the search itself is asked for any of them
	 * (tags still narrow); the pane still sees the plain lists it ticks its boxes from.
	 */
	const ONE_EACH = ['Type', 'Year', 'Author'];
	function shapeSearches() {
		const found = instance();
		if (!found) return;
		const search = found.__search__.bind(found);
		let last: string | undefined;
		found.__search__ = async (term, filters) => {
			if (term !== last && term !== returning?.query) unfolded.clear();
			last = term;
			found.faceted = Object.values(filters ?? {}).some((values) => !Array.isArray(values) || values.length > 0);
			// Once its index is in, Pagefind runs a first search for nothing, which forgot words given before then. A count above zero skips it.
			found.__searchID__ ||= 1;
			await search(term, Object.fromEntries(Object.entries(filters ?? {}).map(([name, values]) => [name, ONE_EACH.includes(name) && Array.isArray(values) && values.length > 1 ? { any: values } : values])));
			if (returning && term === returning.query) void goBack(returning);
		};
	}

	interface Modal extends HTMLElement { open(): void; close(): void; isOpen: boolean }
	interface ResultList extends HTMLElement {
		resultTemplate: ((page: FoundPage) => Element) | null;
		results: { result: unknown; load(): Promise<void> }[];
	}
	const modalElement = () => document.querySelector<Modal>('pagefind-modal');
	const resultList = () => document.querySelector<ResultList>('pagefind-results');
	const field = () => document.querySelector<HTMLInputElement>('pagefind-modal pagefind-input input');
	/** The part of the overlay that scrolls. */
	const scroller = () => document.querySelector<HTMLElement>('pagefind-modal .pf-modal-body');

	/** Types `query` and ticks `filters`. */
	function searchFor(query: string, filters?: Record<string, string[]>) {
		const input = field();
		if (!input) return;
		input.value = query;
		const found = instance();
		if (!filters || !found) return void input.dispatchEvent(new Event('input', { bubbles: true }));
		found.triggerSearchWithFilters(query, filters);
	}

	/** Set while search is opened on words of its own, not on the last search. */
	let asked = false;
	/**
	 * Opens search, with `query` already typed, as the command palette does. `filters` ticks those
	 * values in the filter pane too, such as `{ Year: ['2018'] }`, and opens their groups.
	 */
	export async function openWith(query = '', filters?: Record<string, string[]>) {
		await loadPagefind();
		const modal = modalElement();
		if (!modal?.open) return;
		asked = !!query || !!filters;
		modal.open();
		if (filters) filterPane.setAttribute('open', [...new Set([...(filterPane.getAttribute('open') ?? '').split(',').filter(Boolean), ...Object.keys(filters)])].join(','));
		if (asked) requestAnimationFrame(() => searchFor(query, filters));
		asked = false;
	}

	/** Keeps the open search and its place in the results for the next time search opens in this tab. */
	function remember() {
		// Still on the way back to the last place: that is the one to keep.
		if (returning || !modalElement()?.isOpen) return;
		const input = field();
		const body = scroller();
		if (!input || !body) return;
		const top = body.getBoundingClientRect().top;
		const first = [...(resultList()?.querySelectorAll<HTMLElement>('[data-pf-result-index]') ?? [])].find((item) => item.getBoundingClientRect().bottom > top);
		rememberSearch({
			query: input.value,
			filters: instance()?.searchFilters ?? {},
			index: Number(first?.dataset.pfResultIndex ?? 0),
			offset: first ? first.getBoundingClientRect().top - top : 0,
			unfolded: [...unfolded]
		});
	}

	/** The search being brought back, until its place is reached or the reader does something else. */
	let returning: SearchMemory | undefined;
	const TAKING_OVER = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'input'] as const;
	function settle() {
		returning = undefined;
		scroller()?.style.removeProperty('visibility');
		for (const type of TAKING_OVER) document.removeEventListener(type, settle, true);
	}

	/** However search is opened, it opens on the last search, unless it was asked for words. */
	function reopenLast() {
		const modal = modalElement();
		if (!modal?.open) return;
		const open = modal.open.bind(modal);
		modal.open = () => {
			if (modal.isOpen) return;
			open();
			const last = asked ? undefined : lastSearch();
			if (!last) return;
			settle();
			returning = last;
			for (const type of TAKING_OVER) document.addEventListener(type, settle, true);
			// After Pagefind has put the cursor in the field.
			requestAnimationFrame(() => {
				if (returning !== last) return;
				const input = field();
				// Closed and opened on one page, the results are still there.
				if (input?.value === last.query && resultList()?.results.length) void goBack(last);
				else {
					for (const url of last.unfolded) unfolded.add(url);
					searchFor(last.query, last.filters);
				}
				// Typing starts a new search.
				input?.select();
			});
		};
	}

	const frame = () => new Promise((done) => requestAnimationFrame(done));
	/** Scrolls to where the results were, once those above are drawn: until then they have no height to go by. */
	async function goBack(to: SearchMemory) {
		const list = resultList();
		const body = scroller();
		if (!list || !body || !list.results.length) return settle();
		const above = list.results.slice(0, to.index + 1);
		if (to.index || to.offset < 0) body.style.visibility = 'hidden';
		for (const result of above) void result.load();
		const start = performance.now();
		while (returning === to && above.some((result) => !result.result) && performance.now() - start < 3000) await frame();
		// Pictures and fonts can still move things for a moment.
		for (let i = 0; i < 20 && returning === to; i++) {
			const item = list.querySelector(`[data-pf-result-index="${above.length - 1}"]`);
			if (item) body.scrollTop += item.getBoundingClientRect().top - body.getBoundingClientRect().top - to.offset;
			body.style.removeProperty('visibility');
			await frame();
		}
		if (returning === to) settle();
	}

	/**
	 * A `?q=` link, such as a browser's search engine entry from /opensearch.xml, opens search on that
	 * query. The parameter comes off the address, so closing search leaves the page's own URL.
	 */
	function openFromUrl() {
		const url = new URL(location.href);
		const query = url.searchParams.get(SEARCH_QUERY_PARAM)?.trim();
		if (query === undefined) return;
		url.searchParams.delete(SEARCH_QUERY_PARAM);
		replaceState(url, {});
		openWith(query);
	}

	/**
	 * Pagefind closes its modal on any click on a result. A ⌘/Ctrl- or Shift-click opens the result in
	 * another tab, so search stays open to try the next one. Only the modal's own handler is skipped:
	 * the browser still follows the link.
	 */
	function keepOpenForNewTab(event: MouseEvent) {
		if (!(event.metaKey || event.ctrlKey || event.shiftKey)) return;
		if (event.target instanceof Element && event.target.closest('pagefind-modal pagefind-results a')) event.stopPropagation();
	}

	function handleResultClick(event: MouseEvent) {
		if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('search-result a') : null;
		if (!link || link.target || link.hasAttribute('download')) return;
		if (!onResultClick?.(new URL(link.href))) return;
		event.preventDefault();
		const modal = link.closest('pagefind-modal') as (HTMLElement & { close(): void }) | null;
		modal?.close();
	}

	/**
	 * What stands for each result until it scrolls into view. A common word finds thousands, so it is one
	 * still element: Pagefind's own is six with three endless animations, which the browser keeps restyling.
	 */
	const placeholder = '<script type="text/pagefind-template" data-template="placeholder"><li class="search-placeholder" aria-hidden="true"></li><\/script>';
</script>

<div class="site-search" bind:this={root}>
	<!-- No `preload`: loading the index draws every filter (about 20,000 elements) into the closed dialog
	     on every page. Opening search loads it. No `faceted` either: `shapeSearches` says when. -->
	<pagefind-config bundle-path="/pagefind/"></pagefind-config>
	<!-- ⌘K is the command palette; / opens search directly. -->
	<pagefind-modal-trigger compact hide-shortcut shortcut="/" placeholder="Search posts, books, wiki, and Are.na">
		<!-- Match Pagefind's button before its browser-only upgrade replaces this markup. -->
		<button class="pf-trigger-btn" type="button" aria-label="Search posts, books, wiki, and Are.na" aria-haspopup="dialog" aria-expanded="false">
			<span class="pf-trigger-icon" aria-hidden="true"></span>
		</button>
	</pagefind-modal-trigger>
	<pagefind-modal>
		<pagefind-modal-header>
			<h2 class="search-heading">Search</h2>
			<pagefind-input placeholder="Search posts, books, wiki, and Are.na…"></pagefind-input>
		</pagefind-modal-header>
		<pagefind-modal-body>
			<div class="search-layout">
				<aside class="search-filters" aria-label="Search filters">
					<pagefind-filter-pane bind:this={filterPane} open="Type" sort="count-desc"></pagefind-filter-pane>
				</aside>
				<div class="search-content">
					<pagefind-summary></pagefind-summary>
					<pagefind-results>{@html placeholder}</pagefind-results>
				</div>
			</div>
		</pagefind-modal-body>
		<pagefind-modal-footer>
			<pagefind-keyboard-hints></pagefind-keyboard-hints>
		</pagefind-modal-footer>
	</pagefind-modal>
</div>

<style>
	.site-search {
		--pf-font: ff-dagny-web-pro, system-ui, -apple-system, sans-serif;
		--pf-text: var(--text-primary);
		--pf-text-secondary: var(--text-secondary);
		--pf-text-muted: var(--text-secondary);
		--pf-background: var(--bg-primary);
		--pf-border: var(--border);
		--pf-border-focus: var(--text-primary);
		--pf-hover: var(--surface-2);
		--pf-mark: var(--text-primary);
		--pf-skeleton: rgb(255 255 255 / 8%);
		--pf-skeleton-shine: rgb(255 255 255 / 16%);
		--pf-outline-focus: var(--text-primary);
		--pf-border-radius: var(--radius-sm);
		--pf-modal-max-width: 1080px;
		--pf-modal-max-height: 86dvh;
		--pf-modal-top: 7dvh;
		--pf-modal-backdrop: rgb(0 0 0 / 60%);
		--pf-input-height: 2.75rem;
		--pf-input-font-size: var(--fs-md);
		--pf-summary-font-size: var(--fs-sm);
		--pf-result-title-font-size: var(--fs-lg);
		--pf-result-excerpt-font-size: var(--fs-base);
		display: flex;
	}
	/* The unupgraded modal's children must never participate in the nav layout. */
	pagefind-modal:not(:defined) { display: none; }
	pagefind-modal-trigger {
		--pf-background: var(--segment);
		--pf-border: transparent;
		--pf-border-focus: transparent;
		display: flex;
	}
	pagefind-modal-trigger:hover { --pf-background: var(--segment-hover); }
	/* Pagefind's generated styles have elevated specificity and some hardcoded radii. The trigger is the nav's last segment. */
	.site-search :global(.pf-trigger-btn) {
		display: flex !important;
		align-items: center !important;
		justify-content: center !important;
		gap: var(--space-2) !important;
		width: auto !important;
		min-width: 0 !important;
		height: var(--nav-height) !important;
		padding: 0 var(--space-3) !important;
		border: 0 !important;
		border-radius: 0 var(--radius-sm) var(--radius-sm) 0 !important;
		box-shadow: inset 1px 0 0 var(--segment-divider) !important;
		color: var(--text-primary) !important;
		font-family: inherit !important;
		font-size: var(--fs-sm) !important;
		font-weight: var(--fw-medium) !important;
		line-height: var(--lh-normal) !important;
		letter-spacing: 0.01em !important;
		/* Pagefind resets text smoothing, which made this one label look heavier than its neighbours. */
		-webkit-font-smoothing: antialiased !important;
		-moz-osx-font-smoothing: grayscale !important;
		cursor: pointer;
		transition: background-color var(--duration) var(--ease) !important;
	}
	/* The magnifying glass says enough; the accessible name stays on the button. */
	.site-search :global(.pf-trigger-btn > :not(.pf-trigger-icon)) { display: none !important; }
	.site-search :global(.pf-trigger-btn:focus-visible) { outline: var(--focus-ring) !important; outline-offset: -2px !important; }
	.site-search :global(.pf-trigger-icon) {
		width: auto !important;
		height: auto !important;
		background: none !important;
		mask-image: none !important;
		-webkit-mask-image: none !important;
		font-size: inherit !important;
		line-height: inherit !important;
	}
	@media (max-width: 600px) {
		.site-search :global(.pf-trigger-btn) { padding: 0 0.625rem !important; font-size: var(--fs-lg) !important; }
	}
	.site-search :global(.pf-trigger-icon::before) { content: '🔍'; }
	/*
	 * The overlay is a page of the site: the same ground, type scale, spacing steps, corner radii and
	 * quiet gray controls. Blue stays with the navigation and with selection.
	 */
	.site-search :global(dialog.pf-modal) { border: 1px solid var(--border) !important; border-radius: var(--radius-lg) !important; }
	.site-search :global(.pf-modal-header) { display: block !important; padding: var(--space-5) var(--space-5) var(--space-4) !important; position: relative; border-bottom: 1px solid var(--border-subtle) !important; }
	.search-heading { margin: 0 0 var(--space-4); color: var(--text-primary); font-size: var(--fs-xl); font-weight: var(--fw-medium); line-height: var(--lh-snug); }
	/* Before anything is typed or filtered there is nothing to show, so the overlay is only the field. */
	.site-search :global(dialog.pf-modal:has(.pf-input:placeholder-shown):not(:has(.pf-checkbox-input:checked)) .pf-modal-body) { display: none !important; }
	.site-search :global(dialog.pf-modal:has(.pf-input:placeholder-shown):not(:has(.pf-checkbox-input:checked)) .pf-modal-header) { border-bottom: 0 !important; }
	/* The field matches the site's text inputs. */
	.site-search :global(.pf-input) { border: 1px solid var(--border-strong) !important; border-radius: var(--radius-sm) !important; background: var(--surface-sunken) !important; font-weight: var(--fw-regular) !important; transition: border-color var(--duration) var(--ease); }
	.site-search :global(.pf-input:hover),
	.site-search :global(.pf-input:focus) { border-color: var(--text-primary) !important; box-shadow: none !important; outline: none !important; }
	/* Close and clear are quiet outlined buttons, like the page trail. */
	.site-search :global(.pf-modal-close) { width: var(--nav-height) !important; height: var(--nav-height) !important; border: 1px solid var(--border) !important; border-radius: var(--radius-sm) !important; background: transparent !important; color: var(--text-primary) !important; }
	.site-search :global(.pf-modal-close:hover) { background: var(--surface-2) !important; }
	.site-search :global(.pf-modal-close:focus-visible) { outline: var(--focus-ring) !important; outline-offset: 2px !important; box-shadow: none !important; }
	.site-search :global(.pf-keyboard-key),
	.site-search :global(.pf-modal-footer-key),
	.site-search :global(.pf-key) { border: 0 !important; border-radius: var(--radius-sm) !important; background: var(--surface-2) !important; color: var(--text-secondary) !important; }
	.site-search :global(.pf-modal-body) { padding: 0 var(--space-5) !important; }
	.site-search :global(.pf-modal-footer) { padding: var(--space-3) var(--space-5) !important; border-top: 1px solid var(--border-subtle) !important; color: var(--text-muted); font-size: var(--fs-xs); }
	.search-layout { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: var(--space-6); align-items: start; }
	.search-filters { position: sticky; top: 0; max-height: 58dvh; overflow-y: auto; padding: var(--space-5) var(--space-5) var(--space-5) 0; border-right: 1px solid var(--border-subtle); }
	.search-content { min-width: 0; padding: var(--space-5) 0; }
	.site-search :global(.pf-filter-pane) { padding: 0 !important; border: 0 !important; background: transparent !important; gap: 24px !important; }
	.site-search :global([data-filter-name="Type"]) { order: 0 !important; }
	.site-search :global([data-filter-name="Year"]) { order: 1 !important; }
	.site-search :global([data-filter-name="Tag"]) { order: 2 !important; }
	.site-search :global([data-filter-name="Author"]) { order: 3 !important; }
	.site-search :global(.pf-filter-group-title) { font-size: var(--fs-sm) !important; text-transform: none !important; letter-spacing: 0 !important; font-weight: var(--fw-medium) !important; color: var(--text-primary) !important; }
	.site-search :global(.pf-filter-options) { max-height: 196px !important; overflow-y: auto !important; margin-top: 12px !important; scrollbar-width: thin; }
	.site-search :global(.pf-filter-checkbox) { overflow-wrap: anywhere !important; flex-shrink: 0 !important; line-height: 1.5 !important; min-height: 34px !important; font-size: var(--fs-sm) !important; gap: 10px !important; padding: 3px 0 !important; }
	.site-search :global(.pf-checkbox-input) { width: 14px !important; height: 14px !important; accent-color: var(--accent) !important; }
	.site-search :global(.pf-filter-checkbox:has(input:checked)) { color: white !important; }
	.site-search :global(.pf-filter-checkbox-count) { margin-left: auto !important; padding-left: 8px !important; font-variant-numeric: tabular-nums; opacity: .65; }
	.site-search :global(.pf-summary) { margin: 0 0 var(--space-2) !important; color: var(--text-muted) !important; font-size: var(--fs-sm) !important; }
	/* A title and two lines of words, drawn as one background. */
	.site-search :global(.search-placeholder) {
		--bar: linear-gradient(var(--pf-skeleton) 0 0);
		height: 9rem;
		border-top: 1px solid var(--border-subtle);
		list-style: none;
		background: var(--bar) 0 var(--space-5) / 55% 1.125rem, var(--bar) 0 calc(var(--space-5) + 2.25rem) / 100% 0.875rem, var(--bar) 0 calc(var(--space-5) + 3.75rem) / 80% 0.875rem;
		background-repeat: no-repeat;
	}
	@media (max-width: 640px) {
		.site-search :global(dialog.pf-modal) { border: 0 !important; border-radius: 0 !important; }
		/* Full screen, the overlay keeps the top bar's row: its close button sits exactly where the search button was. */
		.site-search :global(.pf-modal-header) { padding: var(--nav-inset) var(--space-4) var(--space-4) !important; }
		.site-search :global(.pf-modal-close) { position: absolute !important; top: var(--nav-inset) !important; right: var(--nav-inset) !important; width: var(--search-button-width, var(--nav-height)) !important; }
		.search-heading { display: flex; align-items: center; min-height: var(--nav-height); margin-bottom: var(--space-3); padding-right: calc(var(--nav-height) + var(--space-3)); }
		.site-search :global(.pf-modal-body) { padding: 0 var(--space-4) !important; }
		.site-search :global(.pf-modal-footer) { padding: var(--space-3) var(--space-4) !important; }
		.search-layout { display: block; }
		.search-filters { position: static; max-height: none; overflow: visible; padding: var(--space-4) 0; border-right: 0; border-bottom: 1px solid var(--border-subtle); }
		.site-search :global(.pf-filter-pane) { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 18px 24px !important; align-items: start; }
		.site-search :global(.pf-filter-options) { max-height: 132px !important; }
		.site-search :global(.pf-filter-checkbox) { min-height: 40px !important; }
		.search-content { padding: var(--space-4) 0; }
	}
</style>
