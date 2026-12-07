<script lang="ts">
	import Icon from '../ui/Icon.svelte';
	import Button from '../ui/Button.svelte';
	import Popover from '../ui/Popover.svelte';
	import ConfirmDialog from '../ui/ConfirmDialog.svelte';
	import PostIndex from '../posts/PostIndex.svelte';
	import type { ComposerKind } from '$lib/composer-kinds';
	import { composerDraftItem, contentDraftItem, mergeDrafts, type ContentDraftSummary, type IndexItem } from '$lib/post-index';

	/** A draft the composer saved to the private drafts repository. */
	/** `updated` is empty for a draft another app wrote without saying when. */
	interface ComposerDraft { id: string; kind: ComposerKind; title: string; updated: string }
	interface ContentDrafts { drafts: ContentDraftSummary[]; error?: string }
	interface Props {
		/** Composer drafts. Leave out when the private drafts repository is not configured. */
		drafts?: ComposerDraft[];
		/** Why the composer drafts could not be listed. Not shown: the list holds what could be listed. */
		error?: string;
		/** Content repository drafts. A promise adds them to the list once it settles. */
		content?: ContentDrafts | Promise<ContentDrafts>;
		/** The composer draft open in the form. */
		currentId?: string;
		/** Sent with the delete form. */
		csrf: string;
		/** Called in place of posting the delete, for Storybook. */
		ondelete?: (id: string) => unknown;
	}
	let { drafts, content, currentId, csrf, ondelete }: Props = $props();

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
	// One list, last saved first, wherever each draft is kept.
	const items = $derived(mergeDrafts((drafts ?? []).map(composerDraftItem), (loaded?.drafts ?? []).map(contentDraftItem)));
	const count = $derived(items.length);
	let query = $state('');

	// Deleting asks first. The question and its form sit outside the panel, which closes as the question opens.
	let asking = $state<IndexItem>();
	let askingTitle = $state('');
	let form = $state<HTMLFormElement>();
	function ask(draft: IndexItem) { asking = draft; askingTitle = draft.title; }
	function agree() {
		if (!asking?.draftId) return;
		if (ondelete) { const id = asking.draftId; asking = undefined; return ondelete(id); }
		// The page that answers replaces this one, so the question stays as it is until then.
		form?.requestSubmit();
		return new Promise(() => {});
	}
</script>

<Popover panelClass="drafts-panel" align="end" label="Drafts ({count})">
	{#snippet trigger()}<Icon name="drafts" size={20} /><span class="count-badge">{count}</span>{/snippet}
	<!-- Full page loads: opening a draft must start the form from the draft, not the current state. -->
	<div class="draft-list" data-sveltekit-reload>
		<PostIndex {items} label="Drafts" bind:query current={currentId ? `composer:${currentId}` : undefined}>
			{#snippet action(item)}
				{#if item.draftId}<Button variant="icon" size="sm" icon="close" label="Delete {item.title}" onclick={() => ask(item)} />{/if}
			{/snippet}
		</PostIndex>
	</div>
</Popover>
<ConfirmDialog bind:open={() => !!asking, (open) => { if (!open) asking = undefined; }} title="Delete this draft?" confirm="Delete" onconfirm={agree}>“{askingTitle}” will be deleted.</ConfirmDialog>
<form bind:this={form} method="POST" action="?/discard" hidden>
	<input type="hidden" name="csrf" value={csrf} />
	<input type="hidden" name="id" value={asking?.draftId ?? ''} />
</form>

<style>
	.count-badge { min-width: 1em; font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
	.draft-list { padding: var(--space-1); }
</style>
