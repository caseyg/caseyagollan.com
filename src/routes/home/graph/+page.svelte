<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import GraphEditor from '$lib/components/home/GraphEditor.svelte';
	import { Button, Notice, Page, PageHeader } from '$lib/components/ui';
	import { GRAPH_MARKDOWN } from '$lib/data/graph-data';
	import { cleanGraph, currentGraph, graphHash, sourcesToAdd, withSources } from '$lib/graph-markdown';
	import { HOME_GRAPH_API, readDemoGraph, writeDemoGraph } from '$lib/home-graph';
	import { demoRequested } from '$lib/home-text';
	import type { InsightSource } from '$lib/insight-types';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	/** `?owner=demo` off production: the editor without signing in, the graph kept in this browser. */
	let demo = $state(false);
	const stored = data.signedIn ? currentGraph(GRAPH_MARKDOWN, data.saved) : GRAPH_MARKDOWN;
	// Links set to always show from the homepage's menu join the file, to be saved with it.
	let text = $state(data.signedIn ? withSources(stored, sourcesToAdd(stored, data.pinned)) : stored);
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
			{#key demo}<GraphEditor bind:value={text} {focus} describe={data.signedIn ? describe : undefined} />{/key}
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
