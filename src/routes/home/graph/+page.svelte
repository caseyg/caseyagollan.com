<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import GraphEditor from '$lib/components/home/GraphEditor.svelte';
	import { Button, Notice, Page, PageHeader } from '$lib/components/ui';
	import { GRAPH_MARKDOWN } from '$lib/data/graph-data';
	import { CENTER, cleanGraph, currentGraph, graphHash, parseGraph, sourcesToAdd, withSources } from '$lib/graph-markdown';
	import { applyAction, emptyCuration, parseCuration, urlKey, type CurationAction, type GraphCuration } from '$lib/graph-curation';
	import { wikiSourcesFor } from '$lib/wiki-sources';
	import { HOME_GRAPH_API, readDemoGraph, writeDemoGraph } from '$lib/home-graph';
	import { demoRequested } from '$lib/home-text';
	import type { InsightSource } from '$lib/insight-types';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	/** `?owner=demo` off production: the editor without signing in, the graph kept in this browser. */
	let demo = $state(false);
	const stored = data.signedIn ? currentGraph(GRAPH_MARKDOWN, data.saved) : GRAPH_MARKDOWN;
	// Links set to always show from the homepage's menu join the file, to be saved with it.
	let text = $state(data.signedIn ? withSources(stored, sourcesToAdd(stored, data.curation.pinned)) : stored);
	let saved = $state(stored);
	let saving = $state(false);
	let failure = $state('');
	/** The site has the last save but GitHub refused it, so Save stays to try again. */
	let uncommitted = $state(false);

	const open = $derived(data.signedIn || demo);
	const changed = $derived(text !== saved || uncommitted);
	const home = $derived(demo ? '/?owner=demo' : '/');
	const focus = page.url.searchParams.get('focus') ?? undefined;

	// Unsaved changes are kept in this browser against the graph they began from, and come back.
	const DRAFT = 'home-graph-draft';
	let restored = $state(false);
	onMount(() => {
		if (!data.signedIn && demoRequested()) {
			demo = true;
			text = saved = cleanGraph(readDemoGraph()) ?? GRAPH_MARKDOWN;
		}
		try {
			const kept = JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as { base?: string; text?: string } | null;
			const draft = kept?.base === saved ? cleanGraph(kept.text) : null;
			if (open && draft) text = draft;
		} catch { /* Nothing kept. */ }
		restored = true;
	});
	$effect(() => {
		const draft = text !== saved ? JSON.stringify({ base: saved, text }) : null;
		if (!restored) return;
		try { if (draft) localStorage.setItem(DRAFT, draft); else localStorage.removeItem(DRAFT); } catch { /* Kept on the page only. */ }
	});

	async function save() {
		if (saving || !changed) return;
		failure = '';
		const markdown = cleanGraph(text);
		if (!markdown) { failure = 'The graph needs at least one topic, and can’t be longer than 64 KB.'; return; }
		if (demo) { writeDemoGraph(markdown); saved = text; return; }
		if (!data.signedIn) return;
		saving = true;
		try {
			const response = await fetch(HOME_GRAPH_API, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': data.csrf }, body: JSON.stringify({ markdown, base: graphHash(GRAPH_MARKDOWN) }) });
			const answer = (await response.json().catch(() => ({}))) as { error?: string; github?: string };
			if (!response.ok) throw new Error(answer.error ?? 'The graph wasn’t saved. Try again in a moment.');
			saved = text;
			uncommitted = answer.github === 'failed';
			if (uncommitted) failure = 'The site has this graph, but GitHub didn’t take it. Save again in a moment.';
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The graph wasn’t saved. Try again in a moment.';
		} finally { saving = false; }
	}

	/** Reads a new link's page for its title; the demo, signed in to nothing, names it by its site. */
	async function describe(url: string): Promise<InsightSource> {
		if (!data.signedIn) throw new Error('Not signed in');
		const response = await fetch(HOME_GRAPH_API, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': data.csrf }, body: JSON.stringify({ url }) });
		const answer = (await response.json()) as { source?: InsightSource };
		if (!response.ok || !answer.source) throw new Error('Not read');
		return answer.source;
	}

	// What the homepage shows under a topic beyond the file: the day's search results from the
	// cache, and Casey's wiki pages, looked up for a topic when it is selected as the homepage does
	// on focus. The demo has no cache to read, so it gets a sample.
	const SAMPLE = { research: { sources: [{ url: 'https://www.researchops.community/', title: 'ResearchOps Community', page_age: null, cited_text: 'A global community of research operations practitioners.' }, { url: 'https://example.com/a-page-to-hide', title: 'A page to hide', page_age: null, cited_text: null }], topics: ['Field research'] } };
	let wiki = $state<Record<string, InsightSource[]>>({});
	const cached = $derived<Record<string, { sources: InsightSource[]; topics: string[] }>>(data.signedIn ? data.found : demo ? SAMPLE : {});
	const found = $derived.by(() => {
		const result: Record<string, { sources: InsightSource[]; topics: string[] }> = {};
		for (const topic of [CENTER, ...parseGraph(text).topics]) {
			const entry = cached[topic.toLowerCase().trim()];
			const pages = wiki[topic] ?? [];
			if (!entry && !pages.length) continue;
			const seen = new Set<string>();
			result[topic] = { sources: [...pages, ...(entry?.sources ?? [])].filter((source) => !seen.has(urlKey(source.url)) && !!seen.add(urlKey(source.url))), topics: entry?.topics ?? [] };
		}
		return result;
	});
	function onselect(topic: string | null) {
		if (!topic || topic === CENTER || topic in wiki) return;
		void wikiSourcesFor(topic).then((pages) => { wiki = { ...wiki, [topic]: pages }; });
	}

	// Links and sites set never to show are the homepage menu's, kept apart from the file and changed at once.
	let curation = $state<GraphCuration>(data.signedIn ? parseCuration(data.curation) : emptyCuration());
	const hidden = $derived({ urls: curation.blockedUrls, domains: curation.blockedDomains });
	async function curate(action: Exclude<CurationAction, { action: 'attach' }>) {
		failure = '';
		if (!data.signedIn) { curation = applyAction(curation, action); return; }
		try {
			const response = await fetch('/api/graph-curation', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': data.csrf }, body: JSON.stringify(action) });
			const answer = (await response.json().catch(() => ({}))) as { curation?: unknown; error?: string };
			if (!response.ok) throw new Error(answer.error ?? 'That change wasn’t saved.');
			curation = parseCuration(answer.curation);
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'That change wasn’t saved.';
		}
	}
	const onhide = (what: 'url' | 'domain', url: string) => curate({ action: what === 'url' ? 'block-url' : 'block-domain', url });
	const onshow = (what: 'url' | 'domain', value: string) => curate(what === 'url' ? { action: 'unblock-url', url: value } : { action: 'unblock-domain', domain: value });
	const screenshot = (url: string) => `/api/screenshot?url=${encodeURIComponent(url)}`;

	function onkeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); void save(); }
	}
</script>

<svelte:head><title>Edit homepage graph · Casey Gollan</title></svelte:head>
<svelte:window {onkeydown} />

<Page as="main" width="full" class="home-graph">
	{#if !open}
		<PageHeader trail={[{ label: 'Casey Gollan', href: '/', icon: '👋' }]} />
		<OwnerSignIn title="Sign in to edit the homepage" />
	{:else}
		<ComposerBar close={{ href: home, label: 'Close' }} title="Homepage graph" icon="layout-web">
			{#snippet actions()}
				<Button variant="primary" disabled={saving || !changed} onclick={save}>{saving ? 'Saving…' : changed ? 'Save' : 'Saved'}</Button>
			{/snippet}
		</ComposerBar>
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		<div class="home-graph-canvas">
			{#key demo}<GraphEditor bind:value={text} {focus} describe={data.signedIn ? describe : undefined} {found} {hidden} {onhide} {onshow} {onselect} {screenshot} />{/key}
		</div>
	{/if}
</Page>

<style>
	:global(.page.home-graph) {
		padding-top: var(--space-6);
	}

	/* The graph has the rest of the window. */
	.home-graph-canvas {
		height: calc(100dvh - 9.5rem);
		min-height: 22rem;
	}
</style>
