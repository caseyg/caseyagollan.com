<script lang="ts">
	import { Button, Switch, TextField } from '$lib/components/ui';
	import type { TagUse } from '$lib/tag-tree';

	interface Props {
		name: string;
		description: string;
		hidden: boolean;
		use?: TagUse;
		/** Where its page is, when it has one. */
		href?: string;
		onrename: (name: string) => void;
		ondescribe: (description: string) => void;
		onhide: (hidden: boolean) => void;
		/** Offered only for a tag nothing uses. */
		onremove?: () => void;
	}

	let { name, description, hidden, use, href, onrename, ondescribe, onhide, onremove }: Props = $props();

	// The name is changed when it is left or Enter is pressed, so a half-typed name renames nothing.
	let draft = $state('');
	$effect.pre(() => {
		draft = name;
	});
	const commit = () => {
		if (draft.trim() && draft.trim() !== name) onrename(draft.trim());
		else draft = name;
	};
</script>

<section class="tag-details" aria-label="#{name}">
	<TextField
		label="Name"
		bind:value={draft}
		selectOnFocus
		onblur={commit}
		onkeydown={(event: KeyboardEvent) => {
			if (event.key === 'Enter') {
				event.preventDefault();
				commit();
			} else if (event.key === 'Escape') draft = name;
		}}
	/>
	<TextField label="Description" multiline value={description} oninput={(event: Event) => ondescribe((event.currentTarget as HTMLTextAreaElement).value)} />
	<Switch checked={hidden} onCheckedChange={(checked: boolean) => onhide(checked)}>Hide from menus</Switch>
	<div class="foot">
		{#if use}
			<span class="uses">
				{#if use.posts}{use.posts} {use.posts === 1 ? 'post' : 'posts'}{/if}{#if use.posts && use.drafts} · {/if}{#if use.drafts}{use.drafts} {use.drafts === 1 ? 'draft' : 'drafts'}{/if}
			</span>
		{/if}
		{#if href}<Button size="sm" variant="quiet" {href}>Open page</Button>{/if}
		{#if onremove}<Button size="sm" variant="quiet" icon="trash" onclick={onremove}>Delete</Button>{/if}
	</div>
</section>

<style>
	.tag-details {
		display: grid;
		gap: var(--space-4);
		align-content: start;
	}

	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.uses {
		margin-inline-end: auto;
		color: var(--text-muted);
		font-size: var(--fs-sm);
		font-variant-numeric: tabular-nums;
	}
</style>
