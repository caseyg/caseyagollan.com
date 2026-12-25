<script lang="ts">
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import { TAGS_CRUMB } from '$lib/components/posts/trail';
	import { TagEditor } from '$lib/components/tags';
	import { Button, Notice, Page, PageHeader } from '$lib/components/ui';
	import { cleanTagTree, EMPTY_TAG_TREE, tagKey, treeToSave, withEveryTag, type TagTree } from '$lib/tag-tree';
	import type { PageData } from './$types';
	import { browser } from '$app/environment';

	let { data }: { data: PageData } = $props();

	const DEMO_KEY = 'tags-demo';
	const SAVE_AFTER = 4000;

	/** What the content repository has (or, with `?owner=demo`, this browser), with every tag in use. */
	function start() {
		if (!data.signedIn) return { before: EMPTY_TAG_TREE, tree: EMPTY_TAG_TREE, saved: '' };
		let first = data.tree;
		if (data.demo && browser) {
			try {
				const kept = localStorage.getItem(DEMO_KEY);
				if (kept) first = cleanTagTree(JSON.parse(kept));
			} catch { /* the build's copy, then */ }
		}
		const all = withEveryTag(first, data.uses, data.names);
		return { before: first, tree: all, saved: JSON.stringify(treeToSave(all, data.uses, first)) };
	}
	const begun = start();
	let before = $state<TagTree>(begun.before);
	let tree = $state<TagTree>(begun.tree);
	let saved = $state(begun.saved);
	let saving = $state(false);
	let failure = $state('');

	const uses = $derived(data.signedIn ? data.uses : {});
	const names = $derived(data.signedIn ? data.names : {});
	const pages = $derived(Object.entries(uses).filter(([, use]) => use.posts).map(([key]) => key));
	const back = $derived(data.signedIn && data.demo ? '/tags?owner=demo' : '/tags');
	const toSave = $derived(JSON.stringify(treeToSave(tree, uses, before)));
	const changed = $derived(!!saved && toSave !== saved);

	let timer: ReturnType<typeof setTimeout> | undefined;
	// Every change saves itself a few seconds after the last one: each save is a commit and a rebuild.
	$effect(() => {
		if (!changed) return;
		clearTimeout(timer);
		timer = setTimeout(() => void save(), SAVE_AFTER);
		return () => clearTimeout(timer);
	});

	function send(body: string, keepalive = false) {
		return fetch('/api/tags', { method: 'POST', credentials: 'same-origin', keepalive, headers: { 'content-type': 'application/json', 'x-csrf-token': (data.signedIn && data.csrf) || '' }, body });
	}

	async function save() {
		if (saving || !data.signedIn) return;
		clearTimeout(timer);
		failure = '';
		const body = toSave;
		if (data.demo) {
			localStorage.setItem(DEMO_KEY, body);
			saved = body;
			return;
		}
		saving = true;
		try {
			const response = await send(body);
			const answer = (await response.json().catch(() => ({}))) as { error?: string };
			if (!response.ok) throw new Error(answer.error ?? 'The tags weren’t saved. Try again in a moment.');
			saved = body;
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The tags weren’t saved. Try again in a moment.';
		} finally {
			saving = false;
		}
	}

	function onpagehide() {
		if (!changed || !data.signedIn) return;
		clearTimeout(timer);
		if (data.demo) localStorage.setItem(DEMO_KEY, toSave);
		else void send(toSave, true).catch(() => {});
	}

	function onkeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			void save();
		}
	}

	// Opened from a tag's page as /tags/edit#name: that tag starts selected.
	const initial = typeof location === 'undefined' ? null : tagKey(decodeURIComponent(location.hash.slice(1))) || null;
</script>

<svelte:head><title>Edit tags · Casey Gollan</title></svelte:head>
<svelte:window {onkeydown} {onpagehide} />

<Page as="main" width="wide" class="tags-edit">
	{#if !data.signedIn}
		<PageHeader trail={[TAGS_CRUMB]} />
		<OwnerSignIn title="Sign in to edit tags" />
	{:else}
		<ComposerBar close={{ href: back, label: 'Close' }} title="Tags" icon="hash">
			{#snippet actions()}
				<Button variant="primary" disabled={saving || !(changed || failure)} onclick={() => save()}>{saving || changed ? 'Saving…' : failure ? 'Save' : 'Saved'}</Button>
			{/snippet}
		</ComposerBar>
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		<TagEditor bind:value={tree} {uses} {names} {pages} {initial} />
	{/if}
</Page>

<style>
	:global(.page.tags-edit) {
		padding-top: var(--space-6);
	}
</style>
