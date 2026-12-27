<script lang="ts">
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import { TAGS_CRUMB } from '$lib/components/posts/trail';
	import { SeriesArranger, TagEditor } from '$lib/components/tags';
	import { Button, Heading, Notice, Page, PageHeader } from '$lib/components/ui';
	import { EMPTY_TAG_TREE, tagKey, treeToSave, withEveryTag, type TagTree } from '$lib/tag-tree';
	import { DEMO_TAGS_KEY, demoTags, KEPT_TAGS_KEY, keptTags } from '$lib/kept-tags';
	import type { PageData } from './$types';
	import { browser } from '$app/environment';
	import { beforeNavigate } from '$app/navigation';

	let { data }: { data: PageData } = $props();

	/** Each save is a commit and a site rebuild, so changes wait for a quiet two minutes (or Save, ⌘S, leaving). */
	const SAVE_AFTER = 120_000;

	/** What the content repository has (or, with `?owner=demo`, this browser), with every tag in use. */
	function start() {
		if (!data.signedIn) return { before: EMPTY_TAG_TREE, tree: EMPTY_TAG_TREE, saved: '' };
		let first = data.tree;
		if (data.demo && browser) first = demoTags() ?? first;
		const all = withEveryTag(first, data.uses, data.names);
		const saved = JSON.stringify(treeToSave(all, data.uses, first));
		const kept = data.demo ? null : keptTree(saved);
		return { before: first, tree: kept ? withEveryTag(kept, data.uses, data.names) : all, saved };
	}
	/** The kept copy, when it is recent and differs from what the content repository answered. */
	function keptTree(answered: string): TagTree | null {
		const kept = browser ? keptTags() : null;
		return kept && kept.written !== answered ? kept.tree : null;
	}
	const begun = start();
	let before = $state<TagTree>(begun.before);
	let tree = $state<TagTree>(begun.tree);
	let saved = $state(begun.saved);
	let saving = $state(false);
	let failure = $state('');

	const uses = $derived(data.signedIn ? data.uses : {});
	const names = $derived(data.signedIn ? data.names : {});
	const back = $derived(data.signedIn && data.demo ? '/tags?owner=demo' : '/tags');
	const toSave = $derived(JSON.stringify(treeToSave(tree, uses, before)));
	const changed = $derived(!!saved && toSave !== saved);

	let timer: ReturnType<typeof setTimeout> | undefined;
	// Every change saves itself once nothing has changed for SAVE_AFTER.
	$effect(() => {
		const latest = toSave;
		if (!changed) return;
		if (!data.demo) localStorage.setItem(KEPT_TAGS_KEY, JSON.stringify({ tree: latest, at: Date.now() }));
		clearTimeout(timer);
		timer = setTimeout(() => void save(), SAVE_AFTER);
		return () => clearTimeout(timer);
	});

	function send(body: string, keepalive = false) {
		return fetch('/api/tags', { method: 'POST', credentials: 'same-origin', keepalive, headers: { 'content-type': 'application/json', 'x-csrf-token': (data.signedIn && data.csrf) || '' }, body });
	}

	async function save() {
		if (!data.signedIn) return;
		if (saving) {
			// A change made while the last save was on its way: try again once it has landed.
			clearTimeout(timer);
			timer = setTimeout(() => void save(), 1000);
			return;
		}
		clearTimeout(timer);
		failure = '';
		const body = toSave;
		if (data.demo) {
			localStorage.setItem(DEMO_TAGS_KEY, body);
			saved = body;
			return;
		}
		saving = true;
		try {
			const response = await send(body);
			const answer = (await response.json().catch(() => ({}))) as { error?: string };
			if (!response.ok) throw new Error(answer.error ?? 'The tags weren’t saved. Try again in a moment.');
			saved = body;
			localStorage.setItem(KEPT_TAGS_KEY, JSON.stringify({ tree: body, at: Date.now() }));
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The tags weren’t saved. Try again in a moment.';
		} finally {
			saving = false;
		}
	}

	/** Leaving, by Close, a link or the browser: what's unsaved goes now. */
	function flush() {
		if (!changed || !data.signedIn) return;
		clearTimeout(timer);
		if (data.demo) localStorage.setItem(DEMO_TAGS_KEY, toSave);
		else void send(toSave, true).catch(() => {});
	}
	const onpagehide = flush;
	beforeNavigate(({ willUnload }) => {
		if (!willUnload) flush();
	});

	function onkeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			void save();
		}
	}

	// Opened from a tag's page as /tags/edit#name: that tag starts selected.
	const initial = typeof location === 'undefined' ? null : tagKey(decodeURIComponent(location.hash.slice(1))) || null;
</script>

<svelte:head><title>Edit series and tags · Casey Gollan</title></svelte:head>
<svelte:window {onkeydown} {onpagehide} />

<Page as="main" width="wide" class="tags-edit">
	{#if !data.signedIn}
		<PageHeader trail={[TAGS_CRUMB]} />
		<OwnerSignIn title="Sign in to edit tags" />
	{:else}
		<ComposerBar close={{ href: back, label: 'Close' }} title="Series and tags" icon="hash">
			{#snippet actions()}
				<Button variant="primary" disabled={saving || !(changed || failure)} onclick={() => save()}>{saving ? 'Saving…' : changed || failure ? 'Save' : 'Saved'}</Button>
			{/snippet}
		</ComposerBar>
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		{#if data.series.length}
			<section class="part" aria-labelledby="edit-series">
				<div class="part-top">
					<Heading level={2} id="edit-series">Series</Heading>
					<Button size="sm" icon="list-ordered" href="/tags/edit/series{data.demo ? '?owner=demo' : ''}">Edit series</Button>
				</div>
				<SeriesArranger bind:value={tree} series={data.series} />
			</section>
			<Heading level={2}>Tags</Heading>
		{/if}
		<TagEditor bind:value={tree} {uses} {names} {initial} />
	{/if}
</Page>

<style>
	:global(.page.tags-edit) {
		padding-top: var(--space-6);
	}

	.part-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}

	.part {
		display: grid;
		gap: var(--space-3);
		margin-block-end: var(--space-7);
	}
</style>
