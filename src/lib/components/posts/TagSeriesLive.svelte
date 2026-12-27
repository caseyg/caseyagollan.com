<script lang="ts">
	import { onMount } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import Button from '../ui/Button.svelte';
	import Notice from '../ui/Notice.svelte';
	import TagSeries from './TagSeries.svelte';
	import TagSeriesEditor from './TagSeriesEditor.svelte';
	import DraftHillLive from './DraftHillLive.svelte';
	import { ownerSignedIn } from '$lib/owner';
	import type { OutlineCandidate, OutlineLine } from '$lib/tag-outline';

	interface Props {
		/** The tag whose outline this is. */
		tag: string;
		/** The outline as the site was built with it. */
		lines: OutlineLine[];
		/** Stand-in owner controls with changes kept on the page, for Storybook. */
		demo?: boolean;
		/** What the stand-in owner can add. */
		demoCandidates?: OutlineCandidate[];
		/** What the stand-in owner can find to link as related. */
		demoOthers?: OutlineCandidate[];
	}

	let { tag, lines: built, demo = false, demoCandidates = [], demoOthers = [] }: Props = $props();

	// The owner's copy, read fresh: a save shows here before the rebuild carries it to the page.
	let owned = $state<OutlineLine[] | null>(null);
	let candidates = $state<OutlineCandidate[]>([]);
	let others = $state<OutlineCandidate[]>([]);
	let csrf = '';
	let canSave = $state(false);
	let editing = $state(false);
	let saving = $state(false);
	let failure = $state('');
	let sent = $state('');

	const lines = $derived(owned ?? built);
	const owner = $derived(owned !== null);
	const toSave = $derived(JSON.stringify(lines.map((line) => ({ ref: line.ref, title: line.title, depth: line.depth, ...(line.related ? { related: true } : {}) }))));
	const changed = $derived(owner && toSave !== sent);

	/** This browser's copy of an arrangement not yet saved, so a failed save or a closed page loses nothing. */
	const keptKey = $derived(`outline-kept:${tag.toLowerCase()}`);
	function keep(next: OutlineLine[] | null) {
		try {
			if (next) localStorage.setItem(keptKey, JSON.stringify(next));
			else localStorage.removeItem(keptKey);
		} catch {
			/* Private browsing: nothing kept. */
		}
	}
	function kept(): OutlineLine[] | null {
		try {
			const value = JSON.parse(localStorage.getItem(keptKey) ?? 'null');
			return Array.isArray(value) ? value : null;
		} catch {
			return null;
		}
	}

	const demoRequested = () => location.hostname !== 'caseyagollan.com' && new URLSearchParams(location.search).get('owner') === 'demo';

	/** The outline as saved here lately, before the rebuild carries it to the page. */
	const savedKey = $derived(`outline-saved:${tag.toLowerCase()}`);
	const SAVED_FOR = 15 * 60_000;
	function lately(): OutlineLine[] | null {
		try {
			const value = JSON.parse(localStorage.getItem(savedKey) ?? 'null') as { lines?: OutlineLine[]; at?: number } | null;
			return value && Array.isArray(value.lines) && Date.now() - (value.at ?? 0) < SAVED_FOR ? value.lines : null;
		} catch {
			return null;
		}
	}

	let loaded = false;
	let loading = $state(false);

	/** The owner's view, read fresh: drafts' current titles, what could go on, and the token to save with. */
	async function load(): Promise<boolean> {
		if (loaded) return true;
		loading = true;
		try {
			const response = await fetch(`/api/tags/outline?tag=${encodeURIComponent(tag)}`, { credentials: 'same-origin', cache: 'no-store' });
			if (!response.ok) return false;
			const answer = (await response.json()) as { csrf: string; canSave: boolean; lines: OutlineLine[]; candidates: OutlineCandidate[]; others?: OutlineCandidate[] };
			csrf = answer.csrf;
			canSave = answer.canSave;
			candidates = answer.candidates;
			others = answer.others ?? [];
			owned = answer.lines;
			sent = toSave;
			loaded = true;
			return true;
		} catch {
			return false;
		} finally {
			loading = false;
		}
	}

	async function arrange() {
		if (await load()) editing = true;
	}

	// The page shows the outline it was built with at once; the owner's fresh copy is read only to arrange it.
	onMount(async () => {
		if (demo || demoRequested()) {
			owned = built;
			candidates = demoCandidates;
			others = demoOthers;
			sent = toSave;
			loaded = true;
			return;
		}
		if (!(await ownerSignedIn())) return;
		owned = lately() ?? built;
		sent = toSave;
		// An arrangement that wasn't saved here before comes back to be saved.
		const unsaved = kept();
		if (unsaved && (await load())) {
			owned = unsaved;
			editing = toSave !== sent;
			if (!editing) keep(null);
		}
	});

	function send(body: string, keepalive = false) {
		return fetch('/api/tags/outline', { method: 'POST', credentials: 'same-origin', keepalive, headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify({ tag, entries: JSON.parse(body) }) });
	}

	/** Done: every save is a commit and a rebuild, so the outline is saved once, when arranging ends. */
	async function done() {
		failure = '';
		if (!changed || demo || !canSave) {
			if (demo || !canSave) sent = toSave;
			editing = false;
			return;
		}
		saving = true;
		const body = toSave;
		try {
			const response = await send(body);
			const answer = (await response.json().catch(() => ({}))) as { error?: string };
			if (!response.ok) throw new Error(answer.error ?? 'The outline wasn’t saved. Try again in a moment.');
			sent = body;
			keep(null);
			try {
				localStorage.setItem(savedKey, JSON.stringify({ lines, at: Date.now() }));
			} catch {
				/* Private browsing: the page waits for the rebuild. */
			}
			editing = false;
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The outline wasn’t saved. Try again in a moment.';
		} finally {
			saving = false;
		}
	}

	/** A new draft carrying the tag, from a title typed into the outline. */
	async function create(title: string): Promise<OutlineCandidate | string> {
		if (demo || !canSave) return { ref: `draft:demo-${Date.now()}`, title, draft: true };
		try {
			const response = await fetch('/api/tags/outline', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify({ action: 'new', tag, title }) });
			const answer = (await response.json().catch(() => ({}))) as { error?: string; candidate?: OutlineCandidate };
			if (!response.ok || !answer.candidate) return answer.error ?? 'The draft wasn’t started. Try again in a moment.';
			return answer.candidate;
		} catch {
			return 'The draft wasn’t started. Try again in a moment.';
		}
	}

	// Leaving with the outline still being arranged: it goes now.
	function flush() {
		if (changed && canSave && !demo) void send(toSave, true).catch(() => {});
	}
	beforeNavigate(({ willUnload }) => {
		if (!willUnload) flush();
	});
</script>

<svelte:window onpagehide={flush} />

<!-- A tag's outline on its page: as built for visitors; for the owner, read fresh and arranged in place. -->
{#if editing}
	<section class="tag-series-live" aria-label="Outline">
		<TagSeriesEditor {lines} {candidates} {others} label="Outline of #{tag}" onlines={(next) => {
				owned = next;
				if (!demo) keep(next);
			}} oncreate={create} />
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		<div class="bar"><Button variant="primary" size="sm" disabled={saving} onclick={done}>{saving ? 'Saving…' : 'Done'}</Button></div>
	</section>
{:else}
	<section class="tag-series-live" class:owner-room={!lines.length && !owner} aria-label="Outline">
		<TagSeries {lines} label="Outline of #{tag}" {tag} />
		{#if lines.some((line) => line.draft)}<DraftHillLive {tag} collapsible {demo} />{/if}
		<div class="bar" class:owner-room={!owner}><Button variant="quiet" size="sm" icon="list-ordered" disabled={loading} onclick={arrange}>{lines.length ? 'Arrange' : 'Outline'}</Button></div>
	</section>
{/if}

<style>
	.tag-series-live {
		display: grid;
		gap: var(--space-3);
		margin-block: var(--space-4) var(--space-6);
	}

	.bar {
		display: flex;
		gap: var(--space-2);
	}
</style>
