<script lang="ts">
	import ConfirmDialog from '../ui/ConfirmDialog.svelte';
	import Icon from '../ui/Icon.svelte';
	import { isComposerKind } from '$lib/composer-kinds';
	import { combinedKind, joinTags, joinTitles } from '$lib/draft-combine';
	import { kindIcon, type IndexItem } from '$lib/post-index';

	interface Result { kind: string; title: string; tags: string[]; notes: string[] }
	interface Props {
		/** Sent with the change. */
		csrf: string;
		/** The two are one now: `item` is the draft `into` has become; `kept` when `from` couldn't be deleted. */
		oncombined: (item: IndexItem, into: IndexItem, from: IndexItem, kept: boolean) => unknown;
		/** Combines on the page only, for Storybook and sample drafts; what doesn't carry over is given here. */
		sample?: { notes?: string[] };
	}

	let { csrf, oncombined, sample }: Props = $props();

	let open = $state(false);
	let into = $state.raw<IndexItem>();
	let from = $state.raw<IndexItem>();
	let result = $state.raw<Result>();
	/** Titles written for them that aren't saved yet. */
	let titles: { intoTitle?: string; fromTitle?: string } = {};
	let ready = $state(false);
	let error = $state('');

	/** Asks whether to add draft `source` to the end of draft `target`, and does it on yes. `unsaved` are titles they were given and don't have yet. */
	export async function ask(source: IndexItem, target: IndexItem, unsaved: { intoTitle?: string; fromTitle?: string } = {}) {
		titles = unsaved;
		from = source;
		into = target;
		error = '';
		ready = !!sample;
		// What the lines say already, until the drafts themselves are read.
		result = {
			kind: isComposerKind(target.kind) && isComposerKind(source.kind) ? combinedKind(target.kind, source.kind) : target.kind,
			title: joinTitles(target.title, source.title), tags: joinTags(target.tags ?? [], source.tags ?? []), notes: sample?.notes ?? []
		};
		open = true;
		if (sample) return;
		const answer = await fetch(`/api/drafts/combine?${new URLSearchParams({ into: target.draftId ?? '', from: source.draftId ?? '', ...titles })}`, { headers: { accept: 'application/json' } }).catch(() => undefined);
		const body = (await answer?.json().catch(() => null)) as (Result & { error?: string }) | null | undefined;
		// Another two were dropped together meanwhile.
		if (from !== source || into !== target) return;
		if (!answer?.ok || !body) { error = body?.error ?? 'The drafts couldn’t be read.'; return; }
		result = body;
		ready = true;
	}

	async function agree() {
		if (!into || !from || !result) return;
		const [target, source] = [into, from];
		error = '';
		if (sample) {
			open = false;
			return oncombined({ ...target, kind: result.kind, title: result.title, tags: result.tags }, target, source, false);
		}
		const answer = await fetch('/api/drafts/combine', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify({ into: target.draftId, from: source.draftId, ...titles }) }).catch(() => undefined);
		const body = (await answer?.json().catch(() => null)) as { item?: IndexItem; kept?: boolean; error?: string } | null | undefined;
		if (!answer?.ok || !body?.item) { error = body?.error ?? 'The drafts couldn’t be combined.'; return; }
		open = false;
		oncombined(body.item, target, source, !!body.kept);
	}
</script>

<!--
	The question asked when a draft is dropped onto another in the drafts list or a series: what the two become
	(type, title, tags) and anything that doesn't carry over. Open it with `ask(from, into)`.
	Storybook `Posts/CombineDrafts`.
-->
<ConfirmDialog bind:open title="Combine these drafts?" confirm="Combine" onconfirm={agree} waiting={!ready} {error}>
	{#if from && into && result}
		<span class="part">“{from.title}” will be added to the end of “{into.title}”, then deleted.</span>
		<span class="result">
			<Icon name={kindIcon(result.kind)} size={16} />
			<span class="words">
				<span class="title">{result.title}</span>
				{#if result.tags.length}<span class="tags">{result.tags.map((tag) => `#${tag}`).join(' ')}</span>{/if}
			</span>
		</span>
		{#each result.notes as note (note)}<span class="part">{note}</span>{/each}
	{/if}
</ConfirmDialog>

<style>
	.part { display: block; }
	.part + .part { margin-top: var(--space-1); }
	.result { display: flex; gap: var(--space-2); margin: var(--space-3) 0; padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm); background: var(--surface-1); color: var(--text-primary); }
	.result :global(svg) { flex: none; margin-top: 0.15em; color: var(--text-muted); }
	.words { display: grid; min-width: 0; }
	.tags { color: var(--text-muted); font-size: var(--fs-xs); }
</style>
