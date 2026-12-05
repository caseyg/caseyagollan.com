<script module lang="ts">
	import type { IconName } from '../ui/Icon.svelte';

	/** Somewhere else the post can be taken: its file on GitHub, its syndicate page. */
	export interface ComposerLink { label: string; icon?: IconName; href: string; /** Opens in a new tab. */ external?: boolean }
</script>

<script lang="ts">
	import ConfirmDialog from '../ui/ConfirmDialog.svelte';
	import MoreMenu from '../ui/MoreMenu.svelte';
	import type { ContextMenuItem } from '../ui/ContextMenu.svelte';

	interface Props {
		links?: ComposerLink[];
		/** The draft that “Delete draft…” deletes, by its title. Leave out for a draft not yet saved. */
		draft?: { title: string };
		/** The published post that “Delete post…” deletes, by its title. */
		post?: { title: string };
		/** Where the delete is posted, and what goes with it. Leave `action` out to post to the page's own address. */
		remove?: { action?: string; fields: Record<string, string> };
		/** Shows “Unpublish”, which turns a published post back into a draft. */
		onunpublish?: () => unknown;
		/** Called in place of posting the form, for Storybook. */
		ondelete?: () => unknown;
	}

	let { links = [], draft, post, remove, onunpublish, ondelete }: Props = $props();

	const doomed = $derived(draft ?? post);
	const noun = $derived(draft ? 'draft' : 'post');

	let asking = $state(false);
	let form = $state<HTMLFormElement>();

	const items = $derived<ContextMenuItem[]>([
		...links.map((link, index) => ({ value: `link:${index}`, label: link.label, icon: link.icon })),
		...(onunpublish ? [{ value: 'unpublish', label: 'Unpublish' }] : []),
		...(doomed ? [{ value: 'delete', label: `Delete ${noun}…`, destructive: true }] : [])
	]);

	function act(value: string) {
		if (value === 'delete') { asking = true; return; }
		if (value === 'unpublish') { onunpublish?.(); return; }
		const link = links[Number(value.slice(5))];
		if (!link) return;
		if (link.external) window.open(link.href, '_blank', 'noopener,noreferrer');
		// A full page load, as the bar's other links: the next page starts from the stored post.
		else window.location.assign(link.href);
	}

	function agree() {
		if (ondelete) return ondelete();
		// The page that answers replaces this one, so the dialog stays as it is until then.
		form?.requestSubmit();
		return new Promise(() => {});
	}
</script>

<!--
	The ⋯ at the end of the composer bar's icons: where else the post can be taken, Unpublish for a
	published post, and Delete draft or Delete post, which asks first. The delete is an ordinary form post, answered by the page's own action.
-->
{#if items.length}
	<MoreMenu label="More" align="end" {items} onAction={act} />
	{#if doomed}
		<ConfirmDialog bind:open={asking} title="Delete this {noun}?" confirm="Delete" onconfirm={agree}>“{doomed.title}” will be deleted.</ConfirmDialog>
		{#if remove}
			<form bind:this={form} method="POST" action={remove.action} hidden>
				{#each Object.entries(remove.fields) as [name, value] (name)}<input type="hidden" {name} {value} />{/each}
			</form>
		{/if}
	{/if}
{/if}
