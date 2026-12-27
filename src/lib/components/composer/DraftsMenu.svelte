<script lang="ts">
	import Icon from '../ui/Icon.svelte';
	import Popover from '../ui/Popover.svelte';
	import Notice from '../ui/Notice.svelte';
	import PostIndex from '../posts/PostIndex.svelte';
	import DraftMenu from '../posts/DraftMenu.svelte';
	import DraftActions from '../posts/DraftActions.svelte';
	import type { ComposerKind } from '$lib/composer-kinds';
	import { composerDraftItem, contentDraftItem, mergeDrafts, type ContentDraftSummary, type DraftSeries } from '$lib/post-index';

	/** A draft the composer saved to the private drafts repository. */
	/** `updated` is empty for a draft another app wrote without saying when. */
	interface ComposerDraft { id: string; kind: ComposerKind; title: string; updated: string; tags?: string[]; position?: number }
	interface ContentDrafts { drafts: ContentDraftSummary[]; error?: string }
	interface Props {
		/** Composer drafts. Leave out when the private drafts repository is not configured. */
		drafts?: ComposerDraft[];
		/** Why the drafts came from the drafts folder rather than the drafts hub, shown above the list. */
		error?: string;
		/** Content repository drafts. A promise adds them to the list once it settles. */
		content?: ContentDrafts | Promise<ContentDrafts>;
		/** The series "Your own order" puts drafts under, once read. */
		series?: Promise<DraftSeries[]>;
		/** The composer draft open in the form. */
		currentId?: string;
		/** Sent with the delete form. */
		csrf: string;
		/** The composer as it is, which the drafts' actions come back to. */
		back?: string;
		/** Called in place of posting a delete or a change of type, for Storybook. */
		ondelete?: (id: string) => unknown;
		onmove?: (id: string, kind: ComposerKind) => unknown;
	}
	let { drafts, error, content, series, currentId, csrf, back = '/new/note/', ondelete, onmove }: Props = $props();

	let loaded = $state<ContentDrafts>();
	$effect(() => {
		const pending = content;
		loaded = undefined;
		if (!pending) return;
		let current = true;
		// A failed lookup lists nothing more; Casey asked for no error line here (2026-12-07).
		Promise.resolve(pending).then(value => { if (current) loaded = value; }, () => { if (current) loaded = { drafts: [] }; });
		return () => { current = false; };
	});
	let grouped = $state.raw<DraftSeries[]>([]);
	$effect(() => {
		let current = true;
		void series?.then((read) => { if (current) grouped = read; });
		return () => { current = false; };
	});
	// One list, last saved first, wherever each draft is kept.
	const items = $derived(mergeDrafts((drafts ?? []).map(composerDraftItem), (loaded?.drafts ?? []).map(contentDraftItem)));
	const count = $derived(items.length);
	let query = $state('');
	let kinds = $state<string[]>([]);
	let actions = $state<DraftActions>();
</script>

<Popover panelClass="drafts-panel" align="end" label="Drafts ({count})">
	{#snippet trigger()}<Icon name="drafts" size={20} /><span class="count-badge">{count}</span>{/snippet}
	<!-- Full page loads: opening a draft must start the form from the draft, not the current state. -->
	<div class="draft-list" data-sveltekit-reload>
		{#if error}<Notice tone="error">{error}</Notice>{/if}
		<PostIndex {items} label="Drafts" filters sortable series={grouped} bind:query bind:kinds current={currentId ? `composer:${currentId}` : undefined}>
			{#snippet action(item)}
				{#if item.draftId}<DraftMenu {item} ondelete={(one) => actions?.remove(one)} onmove={(one, kind) => actions?.move(one, kind)} />{/if}
			{/snippet}
		</PostIndex>
	</div>
</Popover>
<DraftActions bind:this={actions} {csrf} {back} ondelete={ondelete ? (item) => ondelete(item.draftId!) : undefined} onmove={onmove ? (item, kind) => onmove(item.draftId!, kind) : undefined} />

<style>
	.count-badge { min-width: 1em; font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
	.draft-list { padding: var(--space-1); }
	.draft-list :global(.notice) { margin: 0 0 var(--space-2); }
</style>
