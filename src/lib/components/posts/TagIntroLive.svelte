<script lang="ts">
	import { onMount } from 'svelte';
	import TagIntro, { type TagChild } from './TagIntro.svelte';
	import { Button, Notice, Row, RowList, Switch, TagsField, TextField } from '$lib/components/ui';
	import { ownerSignedIn } from '$lib/owner';
	import { tagKey, type TagUse } from '$lib/tag-tree';
	import type { OutlineLine, SeriesProgress } from '$lib/tag-outline';

	interface Props {
		/** The tag as the site was built with it. */
		name: string;
		/** Its description as HTML, as built. */
		description?: string;
		/** The tags under it, as built. */
		children?: TagChild[];
		/** The progress of the series its page holds. */
		series?: SeriesProgress;
		/** The series' outline, for its dots. */
		lines?: OutlineLine[];
		/** Stand-in owner with changes kept on the page, for Storybook and `?owner=demo`. */
		demo?: boolean;
		/** What the stand-in owner's fields suggest. */
		demoTags?: string[];
		/** The tag it sits under, for the stand-in owner. */
		demoParent?: string;
	}

	let { name: builtName, description: builtDescription = '', children: builtChildren = [], series, lines = [], demo: demoProp = false, demoTags = [], demoParent }: Props = $props();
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

	let owner = $state(false);
	let editing = $state(false);
	let loading = $state(false);
	let saving = $state(false);
	let failure = $state('');
	let csrf = '';
	let uses = $state<Record<string, TagUse>>({});
	let suggestions = $state<string[]>([]);
	let before = $state<Owned | null>(null);
	let shown = $state<Shown | null>(null);

	// The form.
	let name = $state('');
	let description = $state('');
	let hidden = $state(false);
	let under = $state<string[]>([]);
	let subtags = $state<string[]>([]);

	const savedKey = $derived(`tag-saved:${tagKey(builtName)}`);
	const SAVED_FOR = 15 * 60_000;

	const demoRequested = () => location.hostname !== 'caseyagollan.com' && new URLSearchParams(location.search).get('owner') === 'demo';

	onMount(async () => {
		if (demoProp || demoRequested()) {
			demo = true;
			owner = true;
			return;
		}
		if (!(await ownerSignedIn())) return;
		owner = true;
		try {
			const value = JSON.parse(localStorage.getItem(savedKey) ?? 'null') as (Shown & { at: number }) | null;
			if (value && Date.now() - value.at < SAVED_FOR) shown = { name: value.name, html: value.html, children: value.children };
		} catch {
			/* The page as built, then. */
		}
	});

	const plain = (html: string) => html.replace(/<\/p>\s*<p>/g, '\n\n').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
	const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

	/** The owner's copy, read fresh from the content repository, and the token to save with. */
	async function load(): Promise<Owned | null> {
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

	async function edit() {
		loading = true;
		failure = '';
		const tag = await load();
		loading = false;
		if (!tag) {
			failure = 'The tag couldn’t be read. Try again in a moment.';
			return;
		}
		before = tag;
		name = tag.name;
		description = tag.description;
		hidden = tag.hidden;
		under = tag.parent ? [tag.parent] : [];
		subtags = tag.children;
		editing = true;
	}

	const same = (a: string[], b: string[]) => a.length === b.length && a.every((one, i) => one === b[i]);

	/** Done: one save, one commit and one rebuild, for everything changed. */
	async function done() {
		if (!before) return;
		const parent = under.at(-1) ?? null;
		const change: Record<string, unknown> = { action: 'tag', tag: before.name };
		if (name.trim() && name.trim() !== before.name) change.name = name.trim();
		if (description.trim() !== before.description) change.description = description;
		if (hidden !== before.hidden) change.hidden = hidden;
		if (parent !== before.parent) change.parent = parent;
		if (!same(subtags, before.children)) change.children = subtags;
		if (Object.keys(change).length === 2) {
			editing = false;
			return;
		}
		failure = '';
		if (demo) {
			before = { name: (change.name as string) ?? before.name, description: description.trim(), hidden, parent, children: [...subtags] };
			shown = { name: before.name, html: before.description ? `<p>${escape(before.description).replace(/\n\n+/g, '</p><p>').replace(/\n/g, '<br>')}</p>` : '', children: before.children };
			editing = false;
			return;
		}
		saving = true;
		try {
			const response = await fetch('/api/tags', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify(change) });
			const answer = (await response.json().catch(() => ({}))) as { error?: string; tag?: { name: string; html: string } | null };
			if (!response.ok) throw new Error(answer.error ?? 'The tag wasn’t saved. Try again in a moment.');
			const now = answer.tag ?? { name: name.trim() || before.name, html: builtDescription };
			shown = { name: now.name, html: now.html, children: [...subtags] };
			try {
				localStorage.setItem(savedKey, JSON.stringify({ ...shown, at: Date.now() }));
			} catch {
				/* Private browsing: the page waits for the rebuild. */
			}
			before = null;
			editing = false;
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The tag wasn’t saved. Try again in a moment.';
		} finally {
			saving = false;
		}
	}

	function cancel() {
		editing = false;
		failure = '';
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
		} else if (event.key === 'Escape' && !saving && !(event.target as HTMLElement | null)?.closest('[role="combobox"], [role="listbox"]')) cancel();
	}
</script>

{#snippet editButton()}<Button variant="quiet" size="sm" icon="pencil" disabled={loading} onclick={edit}>Edit</Button>{/snippet}

<!-- A tag page's header: as built for visitors; for the owner, renamed, described and given its subtags in place. -->
{#if editing}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<form class="tag-intro-edit" aria-label="Edit #{before?.name ?? builtName}" {onkeydown} onsubmit={(event) => { event.preventDefault(); void done(); }}>
		<TextField label="Name" bind:value={name} selectOnFocus />
		<TextField label="Description" multiline bind:value={description} />
		<RowList label="Where #{name || builtName} sits">
			<Row title="Subtags" fill>
				{#snippet action()}<TagsField label="Subtags" icon="hash" bind:value={subtags} suggestions={suggestions.filter((tag) => tagKey(tag) !== tagKey(name))} />{/snippet}
			</Row>
			<Row title="Under" fill>
				{#snippet action()}<TagsField label="Under" icon="hash" bind:value={() => under, (next) => (under = next.slice(-1))} suggestions={suggestions.filter((tag) => tagKey(tag) !== tagKey(name) && !subtags.some((one) => tagKey(one) === tagKey(tag)))} />{/snippet}
			</Row>
			<Row title="Hide from menus">
				{#snippet action()}<Switch bind:checked={hidden} aria-label="Hide from menus" />{/snippet}
			</Row>
		</RowList>
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		<div class="bar">
			<Button type="submit" variant="primary" size="sm" disabled={saving}>{saving ? 'Saving…' : 'Done'}</Button>
			<Button variant="quiet" size="sm" disabled={saving} onclick={cancel}>Cancel</Button>
		</div>
	</form>
{:else}
	<TagIntro name={shown?.name ?? builtName} description={shown ? shown.html : builtDescription} {children} {series} {lines} actions={editButton} actionsPending={!owner} />
	{#if failure}<Notice tone="error">{failure}</Notice>{/if}
{/if}

<style>
	.tag-intro-edit {
		display: grid;
		gap: var(--space-2);
		max-width: var(--measure);
	}

	.tag-intro-edit :global(.text-field) {
		margin: 0;
	}

	.bar {
		display: flex;
		gap: var(--space-2);
	}
</style>
