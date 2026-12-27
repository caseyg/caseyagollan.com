<script lang="ts">
	import { untrack } from 'svelte';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import SeriesOutliner from '$lib/components/posts/SeriesOutliner.svelte';
	import { TAGS_CRUMB } from '$lib/components/posts/trail';
	import { Button, Notice, Page, PageHeader } from '$lib/components/ui';
	import { editOver, seriesChange, seriesParts, withDrafts } from '$lib/series-outliner/rows';
	import { draftRef, type OutlineCandidate, type OutlineLine } from '$lib/tag-outline';
	import type { PageData } from './$types';
	import { browser } from '$app/environment';

	let { data }: { data: PageData } = $props();

	/** This browser's copy of an edit not yet saved, with what it was an edit of. */
	const KEPT = 'series-kept';
	const signedIn = untrack(() => data.signedIn);
	const demo = untrack(() => data.signedIn && data.demo);

	let before = $state.raw<OutlineLine[]>(untrack(() => (data.signedIn ? data.rows : [])));
	const start = begin();
	let rows = $state.raw<OutlineLine[]>(start);
	let pool = $state.raw<OutlineCandidate[]>(untrack(() => (data.signedIn ? data.pool : [])));
	let outliner = $state<SeriesOutliner>();
	let saving = $state(false);
	let failure = $state('');

	function begin(): OutlineLine[] {
		if (!browser || !signedIn || demo) return before;
		try {
			const kept = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as { before: OutlineLine[]; rows: OutlineLine[] } | null;
			return kept ? editOver(before, kept.before, kept.rows) : before;
		} catch {
			return before;
		}
	}
	function store(name: string, value: unknown) {
		try {
			if (value === null) localStorage.removeItem(name);
			else localStorage.setItem(name, JSON.stringify(value));
		} catch {
			/* Private browsing: nothing kept. */
		}
	}

	const loose = $derived(seriesParts(rows).loose.length > 0);
	const change = $derived(seriesChange(before, rows));
	const changed = $derived(!!change || loose);
	const back = demo ? '/tags?owner=demo' : '/tags';

	$effect(() => {
		if (signedIn && !demo) store(KEPT, changed ? { before, rows } : null);
	});

	/** Words that are drafts now, linked, and offered from now on. */
	function link(made: OutlineCandidate[]) {
		pool = [...made, ...pool.filter((one) => !made.some((draft) => draft.ref === one.ref))];
		outliner?.link(made);
	}

	/** Save: every change since the last one, as one commit and one rebuild. */
	async function save() {
		if (!data.signedIn || saving || !changed) return;
		failure = '';
		if (loose || !change) {
			failure = 'The first lines aren’t in a series. Name one above them, starting with #.';
			return;
		}
		const sent = rows;
		if (demo) {
			const made = change.series.flatMap((one) => one.entries).filter((entry) => !entry.ref).map(({ title }): OutlineCandidate => ({ ref: draftRef(`demo-${title.replace(/[^\w-]+/g, '-')}`), title, draft: true, kind: 'draft' }));
			before = withDrafts(sent, made);
			link(made);
			return;
		}
		saving = true;
		try {
			const response = await fetch('/api/tags', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': data.csrf }, body: JSON.stringify({ action: 'series', ...change }) });
			const answer = (await response.json().catch(() => ({}))) as { error?: string; made?: OutlineCandidate[] };
			const made = answer.made ?? [];
			if (response.ok) {
				// Their pages show them from here until the rebuild carries them there.
				const { parts } = seriesParts(withDrafts(sent, made));
				for (const { tag } of change.series) {
					const key = tag.toLowerCase();
					store(`outline-saved:${key}`, { lines: parts.find((part) => part.tag.toLowerCase() === key)?.lines ?? [], at: Date.now() });
				}
				before = withDrafts(sent, made);
			}
			link(made);
			if (!response.ok) throw new Error(answer.error ?? 'The series weren’t saved. Try again in a moment.');
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The series weren’t saved. Try again in a moment.';
		} finally {
			saving = false;
		}
	}

	function onkeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && (event.key.toLowerCase() === 's' || event.key === 'Enter')) {
			event.preventDefault();
			void save();
		}
	}
</script>

<svelte:head><title>Edit series · Casey Gollan</title></svelte:head>
<svelte:window {onkeydown} />

<Page as="main" class="series-edit">
	{#if !data.signedIn}
		<PageHeader trail={[TAGS_CRUMB]} />
		<OwnerSignIn title="Sign in to edit series" />
	{:else}
		<ComposerBar close={{ href: back, label: 'Close' }} title="Series" icon="list-ordered">
			{#snippet actions()}
				<Button variant="primary" disabled={saving || !changed} onclick={save}>{saving ? 'Saving…' : changed ? 'Save' : 'Saved'}</Button>
			{/snippet}
		</ComposerBar>
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		<SeriesOutliner bind:this={outliner} lines={start} {pool} label="Series" onlines={(lines) => (rows = lines)} />
	{/if}
</Page>

<style>
	:global(.page.series-edit) {
		padding-top: var(--space-6);
	}
</style>
