<script lang="ts">
	import { onMount } from 'svelte';
	import GraphEditor from './GraphEditor.svelte';
	import Button from '../ui/Button.svelte';
	import FloatingBar from '../ui/FloatingBar.svelte';
	import Notice from '../ui/Notice.svelte';
	import { GRAPH_MARKDOWN } from '$lib/data/graph-data';
	import { CENTER, cleanGraph, graphHash, parseGraph, sourcesToAdd, withSources } from '$lib/graph-markdown';
	import { applyAction, urlKey, type CurationAction, type GraphCuration } from '$lib/graph-curation';
	import { HOME_GRAPH_API, writeDemoGraph } from '$lib/home-graph';
	import { wikiSourcesFor } from '$lib/wiki-sources';
	import type { InsightSource } from '$lib/insight-types';

	type Found = Record<string, { sources: InsightSource[]; topics: string[] }>;

	interface Props {
		/** The graph as the homepage shows it now, as Markdown: what editing starts from. */
		markdown: string;
		/** `demo` keeps everything in the browser, for trying the editor without signing in. */
		mode: 'owner' | 'demo';
		/** The owner session's token, for saving. */
		csrf?: string | null;
		/** Pins and never-shown links. Hiding and showing again change it at once, apart from Save. */
		curation: GraphCuration;
		/** A topic to open on. */
		focus?: string;
		/** Sample found links, in place of asking the site (stories). */
		sample?: Found;
		/** The graph was saved: the new file, for the page to draw. */
		onsaved?: (markdown: string) => void;
		/** Editing is over, saved or not. */
		onclose?: () => void;
	}

	let { markdown, mode, csrf = null, curation = $bindable(), focus, sample, onsaved, onclose }: Props = $props();

	/*
	 * The homepage graph being edited where it stands: `GraphEditor` in the graph's own place, with
	 * Save and Cancel in its corner. Links set to always show from the graph's menu join the file,
	 * to be saved with it. Unsaved changes are kept in this browser against the graph they began
	 * from and come back; Cancel drops them.
	 */
	const DRAFT = 'home-graph-draft';
	const base = markdown;
	const start = withSources(base, sourcesToAdd(base, curation.pinned));
	let text = $state(start);
	let saved = $state(base);
	let saving = $state(false);
	let failure = $state('');
	/** The site has the last save but GitHub refused it, so Save stays to try again. */
	let uncommitted = $state(false);
	let restored = $state(false);
	const changed = $derived(text !== saved || uncommitted);

	// The day's search results still in the cache, read for the owner; the demo gets a sample.
	const SAMPLE: Found = { research: { sources: [{ url: 'https://www.researchops.community/', title: 'ResearchOps Community', page_age: null, cited_text: 'A global community of research operations practitioners.' }, { url: 'https://example.com/a-page-to-hide', title: 'A page to hide', page_age: null, cited_text: null }], topics: ['Field research'] } };
	let cached = $state<Found>(sample ?? (mode === 'demo' ? SAMPLE : {}));
	let wiki = $state<Record<string, InsightSource[]>>({});

	onMount(() => {
		try {
			const kept = JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as { base?: string; text?: string } | null;
			const draft = kept?.base === base ? cleanGraph(kept.text) : null;
			if (draft) text = draft;
		} catch { /* Nothing kept. */ }
		restored = true;
		if (mode === 'owner' && !sample) {
			void fetch(`${HOME_GRAPH_API}?owner&found`, { credentials: 'same-origin' })
				.then(async (response) => (response.ok ? ((await response.json()) as { found?: Found }).found : undefined))
				.then((found) => { if (found) cached = found; })
				.catch(() => { /* The file alone is drawn. */ });
		}
	});
	$effect(() => {
		const draft = text !== saved ? JSON.stringify({ base: saved, text }) : null;
		if (!restored) return;
		try { if (draft) localStorage.setItem(DRAFT, draft); else localStorage.removeItem(DRAFT); } catch { /* Kept on the page only. */ }
	});

	const found = $derived.by(() => {
		const result: Found = {};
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

	const post = (address: string, body: unknown) => fetch(address, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf ?? '' }, body: JSON.stringify(body) });

	async function save() {
		if (saving) return;
		if (!changed) return close();
		failure = '';
		const file = cleanGraph(text);
		if (!file) { failure = 'The graph needs at least one topic, and can’t be longer than 64 KB.'; return; }
		if (mode === 'demo') {
			writeDemoGraph(file);
			saved = text;
			onsaved?.(file);
			return close();
		}
		saving = true;
		try {
			const response = await post(HOME_GRAPH_API, { markdown: file, base: graphHash(GRAPH_MARKDOWN) });
			const answer = (await response.json().catch(() => ({}))) as { error?: string; github?: string };
			if (!response.ok) throw new Error(answer.error ?? 'The graph wasn’t saved. Try again in a moment.');
			saved = text;
			onsaved?.(file);
			uncommitted = answer.github === 'failed';
			if (uncommitted) failure = 'The site has this graph, but GitHub didn’t take it. Save again in a moment.';
			else close();
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The graph wasn’t saved. Try again in a moment.';
		} finally { saving = false; }
	}

	/** Ends editing with nothing kept in the browser: after a save, or to drop what was changed. */
	function close() {
		restored = false;
		try { localStorage.removeItem(DRAFT); } catch { /* Nothing kept. */ }
		onclose?.();
	}

	/** Reads a new link's page for its title; the demo, signed in to nothing, names it by its site. */
	async function describe(url: string): Promise<InsightSource> {
		const response = await post(HOME_GRAPH_API, { url });
		const answer = (await response.json()) as { source?: InsightSource };
		if (!response.ok || !answer.source) throw new Error('Not read');
		return answer.source;
	}

	const hidden = $derived({ urls: curation.blockedUrls, domains: curation.blockedDomains });
	async function curate(action: Exclude<CurationAction, { action: 'attach' }>) {
		failure = '';
		if (mode === 'demo') { curation = applyAction(curation, action); return; }
		try {
			const response = await post('/api/graph-curation', action);
			const answer = (await response.json().catch(() => ({}))) as { curation?: GraphCuration; error?: string };
			if (!response.ok || !answer.curation) throw new Error(answer.error ?? 'That change wasn’t saved.');
			curation = answer.curation;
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

<svelte:window {onkeydown} />

<div class="graph-edit-pane">
	<GraphEditor bind:value={text} {focus} describe={mode === 'owner' ? describe : undefined} {found} {hidden} {onhide} {onshow} {onselect} {screenshot} />
	<div class="graph-edit-save">
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		<FloatingBar label="Save" size="sm">
			<Button variant="primary" size="sm" disabled={saving} onclick={save}>{saving ? 'Saving…' : changed ? 'Save' : 'Done'}</Button>
			{#if changed}<Button variant="quiet" size="sm" disabled={saving} onclick={close}>Cancel</Button>{/if}
		</FloatingBar>
	</div>
</div>

<style>
	.graph-edit-pane {
		position: relative;
		width: 100%;
		height: 100%;
	}

	.graph-edit-pane :global(.graph-editor) {
		border-radius: 0;
	}

	.graph-edit-save {
		position: absolute;
		right: var(--space-2);
		bottom: var(--space-2);
		display: grid;
		gap: var(--space-2);
		justify-items: end;
		max-width: calc(100% - 2 * var(--space-2));
	}
</style>
