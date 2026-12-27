<script lang="ts">
	import { onMount } from 'svelte';
	import TagIntro, { type TagChild } from './TagIntro.svelte';
	import TagSeriesEditor from './TagSeriesEditor.svelte';
	import { Button, Disclosure, Notice, Row, RowList, Switch, TagsField, TextField } from '$lib/components/ui';
	import { ownerSignedIn } from '$lib/owner';
	import { tagKey, type TagUse } from '$lib/tag-tree';
	import { TagPageEdit } from '$lib/tag-page-edit.svelte';
	import type { OutlineCandidate, OutlineLine, SeriesProgress } from '$lib/tag-outline';

	interface Props {
		/** The tag as the site was built with it. */
		name: string;
		/** Its description as HTML, as built. */
		description?: string;
		/** The tags under it, as built. */
		children?: TagChild[];
		/** The progress of the series its page holds. */
		series?: SeriesProgress;
		/** Its outline as built: for the series' dots, and what the editor arranges. */
		lines?: OutlineLine[];
		/** Shared with the outline drawn under the header, which steps aside while this is open and shows what it saved. */
		edit?: TagPageEdit;
		/** Stand-in owner with changes kept on the page, for Storybook and `?owner=demo`. */
		demo?: boolean;
		/** What the stand-in owner's fields suggest. */
		demoTags?: string[];
		/** The tag it sits under, for the stand-in owner. */
		demoParent?: string;
		/** What the stand-in owner can put on the outline. */
		demoCandidates?: OutlineCandidate[];
		/** What the stand-in owner can find to link as related. */
		demoOthers?: OutlineCandidate[];
	}

	let { name: builtName, description: builtDescription = '', children: builtChildren = [], series, lines: builtLines = [], edit = new TagPageEdit(), demo: demoProp = false, demoTags = [], demoParent, demoCandidates = [], demoOthers = [] }: Props = $props();
	let demo = $state(false);

	/** The tag as the owner's GET answers it: Markdown, where it sits, what sits under it. */
	interface Owned {
		name: string;
		description: string;
		hidden: boolean;
		parent: string | null;
		children: string[];
	}

	/** What the page shows after a save here, before the rebuild carries it to the page. */
	interface Shown {
		name: string;
		html: string;
		children: string[];
	}

	/** Everything the editor holds, as typed. */
	interface Form {
		name: string;
		description: string;
		hidden: boolean;
		under: string[];
		subtags: string[];
		outline: OutlineLine[];
	}

	let owner = $state(false);
	let loading = $state(false);
	let saving = $state(false);
	let failure = $state('');
	let csrf = '';
	let uses = $state<Record<string, TagUse>>({});
	let suggestions = $state<string[]>([]);
	let candidates = $state<OutlineCandidate[]>([]);
	let others = $state<OutlineCandidate[]>([]);
	let before = $state<Owned | null>(null);
	let outlineBefore = $state<OutlineLine[]>([]);
	let shown = $state<Shown | null>(null);
	let more = $state(false);

	// The form.
	let name = $state('');
	let description = $state('');
	let hidden = $state(false);
	let under = $state<string[]>([]);
	let subtags = $state<string[]>([]);
	let outline = $state<OutlineLine[]>([]);

	const key = $derived(tagKey(builtName));
	const savedKey = $derived(`tag-saved:${key}`);
	const outlineSavedKey = $derived(`outline-saved:${builtName.toLowerCase()}`);
	/** This browser's copy of an edit not yet saved, so a failed save or a closed page loses nothing. */
	const keptKey = $derived(`tag-edit-kept:${key}`);
	const SAVED_FOR = 15 * 60_000;

	const demoRequested = () => location.hostname !== 'caseyagollan.com' && new URLSearchParams(location.search).get('owner') === 'demo';

	function stored<T>(name: string): T | null {
		try {
			return JSON.parse(localStorage.getItem(name) ?? 'null') as T | null;
		} catch {
			return null;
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

	onMount(async () => {
		if (demoProp || demoRequested()) {
			demo = true;
			owner = true;
			return;
		}
		if (!(await ownerSignedIn())) return;
		owner = true;
		// What was saved here lately, until the rebuild carries it to the page.
		const header = stored<Shown & { at: number }>(savedKey);
		if (header && Date.now() - header.at < SAVED_FOR) shown = { name: header.name, html: header.html, children: header.children };
		const list = stored<{ lines?: OutlineLine[]; at?: number }>(outlineSavedKey);
		if (list && Array.isArray(list.lines) && Date.now() - (list.at ?? 0) < SAVED_FOR) edit.outline = list.lines;
		// An edit that wasn't saved here before comes back to be saved.
		const unsaved = stored<Partial<Form>>(keptKey);
		// An outline arranged before the page had one editor was kept on its own.
		const arranged = stored<OutlineLine[]>(`outline-kept:${builtName.toLowerCase()}`);
		if (unsaved) void open(unsaved);
		else if (Array.isArray(arranged)) void open({ outline: arranged });
	});

	const plain = (html: string) => html.replace(/<\/p>\s*<p>/g, '\n\n').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
	const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

	/** The owner's copy of the tag, read fresh from the content repository, and the token to save with. */
	async function loadTag(): Promise<Owned | null> {
		if (demo) {
			const children = shown?.children ?? builtChildren.map((child) => child.name);
			suggestions = demoTags;
			return before ?? { name: shown?.name ?? builtName, description: plain(shown?.html ?? builtDescription), hidden: false, parent: demoParent ?? null, children };
		}
		try {
			const response = await fetch(`/api/tags?tag=${encodeURIComponent(builtName)}`, { credentials: 'same-origin', cache: 'no-store' });
			if (!response.ok) return null;
			const answer = (await response.json()) as { csrf: string; uses: Record<string, TagUse>; tag: Owned; tags: string[] };
			csrf = answer.csrf;
			uses = answer.uses;
			suggestions = answer.tags;
			return answer.tag;
		} catch {
			return null;
		}
	}

	/** The owner's copy of its outline: drafts' current titles, and what could go on it. */
	async function loadOutline(): Promise<OutlineLine[] | null> {
		if (demo) {
			candidates = demoCandidates;
			others = demoOthers;
			return edit.outline ?? builtLines;
		}
		try {
			const response = await fetch(`/api/tags/outline?tag=${encodeURIComponent(builtName)}`, { credentials: 'same-origin', cache: 'no-store' });
			if (!response.ok) return null;
			const answer = (await response.json()) as { lines: OutlineLine[]; candidates: OutlineCandidate[]; others?: OutlineCandidate[] };
			candidates = answer.candidates;
			others = answer.others ?? [];
			return answer.lines;
		} catch {
			return null;
		}
	}

	/** Edit: the tag and its outline read fresh, then one form for both. */
	async function open(unsaved?: Partial<Form>) {
		loading = true;
		failure = '';
		const [tag, list] = await Promise.all([loadTag(), loadOutline()]);
		loading = false;
		if (!tag || !list) {
			if (!unsaved) failure = 'The tag couldn’t be read. Try again in a moment.';
			return;
		}
		before = tag;
		outlineBefore = list;
		name = unsaved?.name ?? tag.name;
		description = unsaved?.description ?? tag.description;
		hidden = unsaved?.hidden ?? tag.hidden;
		under = unsaved?.under ?? (tag.parent ? [tag.parent] : []);
		subtags = unsaved?.subtags ?? tag.children;
		outline = unsaved?.outline ?? list;
		// Where it sits and hiding are set once and seldom again: folded unless they say something.
		more = hidden || under.length > 0;
		edit.editing = true;
	}

	const same = (a: string[], b: string[]) => a.length === b.length && a.every((one, i) => one === b[i]);
	const entries = (lines: OutlineLine[]) => lines.map((line) => ({ ref: line.ref, title: line.title, depth: line.depth, ...(line.related ? { related: true } : {}) }));

	/** What Done would send: only what differs from the tag and outline as they were read. */
	const change = $derived.by(() => {
		const result: Record<string, unknown> = {};
		if (!before) return result;
		const parent = under.at(-1) ?? null;
		if (name.trim() && name.trim() !== before.name) result.name = name.trim();
		if (description.trim() !== before.description) result.description = description;
		if (hidden !== before.hidden) result.hidden = hidden;
		if (parent !== before.parent) result.parent = parent;
		if (!same(subtags, before.children)) result.children = subtags;
		if (JSON.stringify(entries(outline)) !== JSON.stringify(entries(outlineBefore))) result.outline = entries(outline);
		return result;
	});
	const changed = $derived(Object.keys(change).length > 0);

	// An edit in progress is kept in this browser until it is saved or dropped.
	$effect(() => {
		if (!edit.editing || demo) return;
		store(keptKey, changed ? ({ name, description, hidden, under, subtags, outline } satisfies Form) : null);
	});

	function close() {
		edit.editing = false;
		failure = '';
		if (!demo) {
			store(keptKey, null);
			store(`outline-kept:${builtName.toLowerCase()}`, null);
		}
	}

	/** Done: one save, one commit and one rebuild, for everything changed, the outline included. */
	async function done() {
		if (!before || saving) return;
		if (!changed) return close();
		failure = '';
		const lines = $state.snapshot(outline) as OutlineLine[];
		if (demo) {
			before = { name: (change.name as string) ?? before.name, description: description.trim(), hidden, parent: under.at(-1) ?? null, children: [...subtags] };
			shown = { name: before.name, html: before.description ? `<p>${escape(before.description).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>` : '', children: before.children };
			edit.outline = lines;
			return close();
		}
		saving = true;
		try {
			const response = await fetch('/api/tags', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify({ action: 'tag', tag: before.name, ...change }) });
			const answer = (await response.json().catch(() => ({}))) as { error?: string; tag?: { name: string; html: string } | null };
			if (!response.ok) throw new Error(answer.error ?? 'The tag wasn’t saved. Try again in a moment.');
			const now = answer.tag ?? { name: name.trim() || before.name, html: shown?.html ?? builtDescription };
			shown = { name: now.name, html: now.html, children: [...subtags] };
			store(savedKey, { ...shown, at: Date.now() });
			if (change.outline) {
				edit.outline = lines;
				store(outlineSavedKey, { lines, at: Date.now() });
			}
			before = null;
			close();
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The tag wasn’t saved. Try again in a moment.';
		} finally {
			saving = false;
		}
	}

	/** A new draft carrying the tag, from a title typed into the outline. */
	async function create(title: string): Promise<OutlineCandidate | string> {
		if (demo) return { ref: `draft:demo-${Date.now()}`, title, draft: true };
		try {
			const response = await fetch('/api/tags/outline', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify({ action: 'new', tag: builtName, title }) });
			const answer = (await response.json().catch(() => ({}))) as { error?: string; candidate?: OutlineCandidate };
			if (!response.ok || !answer.candidate) return answer.error ?? 'The draft wasn’t started. Try again in a moment.';
			return answer.candidate;
		} catch {
			return 'The draft wasn’t started. Try again in a moment.';
		}
	}

	/** The tags under it as saved here: the built chip where there is one, else a link when it has posts. */
	const children = $derived.by((): TagChild[] => {
		if (!shown) return builtChildren;
		return shown.children.map((child) => {
			const built = builtChildren.find((one) => tagKey(one.name) === tagKey(child));
			if (built) return { ...built, name: child };
			const use = uses[tagKey(child)];
			return use?.posts ? { name: child, href: `/tags/${tagKey(child)}/`, count: use.posts } : { name: child, drafts: use?.drafts || undefined };
		});
	});

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !saving) {
			event.preventDefault();
			void done();
		} else if (event.key === 'Escape' && !saving && !(event.target as HTMLElement | null)?.closest('[role="combobox"], [role="listbox"], [role="tree"]')) close();
	}
</script>

{#snippet editButton()}<Button variant="quiet" size="sm" icon="pencil" disabled={loading} onclick={() => open()}>Edit</Button>{/snippet}

<!-- A tag page's header: as built for visitors; for the owner, one editor in its place for the tag and its outline, saved together. -->
{#if edit.editing}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<form class="tag-intro-edit" aria-label="Edit #{before?.name ?? builtName}" {onkeydown} onsubmit={(event) => { event.preventDefault(); void done(); }}>
		<TextField label="Name" hideLabel placeholder="Name" bind:value={name} autocapitalize="off" autocomplete="off" spellcheck={false} />
		<TextField label="Description" hideLabel placeholder="Description" multiline bind:value={description} />
		<TagsField label="Subtags" placeholder="Subtags" icon="hash" bind:value={subtags} suggestions={suggestions.filter((tag) => tagKey(tag) !== tagKey(name))} />
		<TagSeriesEditor lines={outline} {candidates} {others} label="Outline of #{name || builtName}" onlines={(next) => (outline = next)} oncreate={create} />
		<Disclosure bind:open={more}>
			{#snippet summary()}More{/snippet}
			<RowList label="Where #{name || builtName} sits" flush>
				<Row title="Under" fill>
					{#snippet action()}<TagsField label="Under" icon="hash" bind:value={() => under, (next) => (under = next.slice(-1))} suggestions={suggestions.filter((tag) => tagKey(tag) !== tagKey(name) && !subtags.some((one) => tagKey(one) === tagKey(tag)))} />{/snippet}
				</Row>
				<Row title="Hide from menus">
					{#snippet action()}<Switch bind:checked={hidden} aria-label="Hide from menus" />{/snippet}
				</Row>
			</RowList>
		</Disclosure>
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		<div class="bar">
			<Button type="submit" variant="primary" size="sm" disabled={saving}>{saving ? 'Saving…' : 'Done'}</Button>
			<Button variant="quiet" size="sm" disabled={saving} onclick={close}>Cancel</Button>
		</div>
	</form>
{:else}
	<TagIntro name={shown?.name ?? builtName} description={shown ? shown.html : builtDescription} {children} {series} lines={edit.outline ?? builtLines} actions={editButton} actionsPending={!owner} />
	{#if failure}<Notice tone="error">{failure}</Notice>{/if}
{/if}

<style>
	.tag-intro-edit {
		display: grid;
		/* A long outline title shortens; it never widens the form past the page. */
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		max-width: var(--measure);
	}

	.tag-intro-edit :global(.text-field) {
		margin: 0;
	}

	/* Done stays in reach under a long outline. */
	.bar {
		position: sticky;
		bottom: 0;
		z-index: 1;
		display: flex;
		gap: var(--space-2);
		padding-block: var(--space-2);
		background: var(--bg-primary);
	}
</style>
