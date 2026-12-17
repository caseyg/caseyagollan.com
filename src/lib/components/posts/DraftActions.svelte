<script lang="ts">
	import ConfirmDialog from '../ui/ConfirmDialog.svelte';
	import type { ComposerKind } from '$lib/composer-kinds';
	import type { IndexItem } from '$lib/post-index';

	interface Props {
		/** Sent with each form. */
		csrf: string;
		/** The page to come back to: the composer as it is (`/new/note/?draft=…`), or `/posts/edit/`. A moved draft that is the one open comes back as its new type. */
		back: string;
		/** Called in place of posting, for Storybook and sample drafts. */
		ondelete?: (item: IndexItem) => unknown;
		onmove?: (item: IndexItem, kind: ComposerKind) => unknown;
	}

	let { csrf, back, ondelete, onmove }: Props = $props();

	// Deleting asks first; changing type doesn't, since it can be changed back.
	let asking = $state<IndexItem>();
	let askingTitle = $state('');
	let moving = $state<{ item: IndexItem; kind: ComposerKind }>();
	let removeForm = $state<HTMLFormElement>();
	let moveForm = $state<HTMLFormElement>();

	/** Asks whether to delete a draft, and deletes it on yes. */
	export function remove(item: IndexItem) { asking = item; askingTitle = item.title; }

	/** Makes a draft another type: the page answering the form replaces this one. */
	export async function move(item: IndexItem, kind: ComposerKind) {
		if (!item.draftId) return;
		if (onmove) return onmove(item, kind);
		moving = { item, kind };
		await Promise.resolve();
		moveForm?.requestSubmit();
	}

	function agree() {
		if (!asking?.draftId) return;
		if (ondelete) { const item = asking; asking = undefined; return ondelete(item); }
		// The page that answers replaces this one, so the question stays as it is until then.
		removeForm?.requestSubmit();
		return new Promise(() => {});
	}
	const onDraftsPage = $derived(back.startsWith('/posts/edit/'));
</script>

<!--
	The forms a drafts list sends for its drafts' ⋯ menus (`DraftMenu`): delete, after asking, and
	change type. Kept outside any panel the list is in, which may close as a question opens.
-->
<ConfirmDialog bind:open={() => !!asking, (open) => { if (!open) asking = undefined; }} title="Delete this draft?" confirm="Delete" onconfirm={agree}>“{askingTitle}” will be deleted.</ConfirmDialog>
<form bind:this={removeForm} method="POST" action={onDraftsPage ? '/new/note/?/discard' : '?/discard'} hidden>
	<input type="hidden" name="csrf" value={csrf} />
	<input type="hidden" name="id" value={asking?.draftId ?? ''} />
	{#if onDraftsPage}<input type="hidden" name="return" value="/posts/edit/" />{/if}
</form>
<form bind:this={moveForm} method="POST" action="/new/{moving?.kind ?? 'note'}/?/move" hidden>
	<input type="hidden" name="csrf" value={csrf} />
	<input type="hidden" name="id" value={moving?.item.draftId ?? ''} />
	<input type="hidden" name="return" value={back} />
</form>
