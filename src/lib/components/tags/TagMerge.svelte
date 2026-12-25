<script lang="ts">
	import { Button, ChoiceMenu, Heading } from '$lib/components/ui';
	import type { TagUse } from '$lib/tag-tree';

	interface Props {
		/** The picked tags, by lower-case tag, each with how it is written and how much uses it. */
		tags: { key: string; name: string; use?: TagUse }[];
		/** The tag they become. */
		into: string;
		oninto: (key: string) => void;
		onmerge: () => void;
		oncancel: () => void;
	}

	let { tags, into, oninto, onmerge, oncancel }: Props = $props();

	const uses = (use?: TagUse) => [use?.posts ? `${use.posts} ${use.posts === 1 ? 'post' : 'posts'}` : '', use?.drafts ? `${use.drafts} ${use.drafts === 1 ? 'draft' : 'drafts'}` : ''].filter(Boolean).join(' · ');
	const choices = $derived(tags.map((tag) => ({ value: tag.key, label: `#${tag.name}`, detail: uses(tag.use) || undefined })));
	const target = $derived(tags.find((tag) => tag.key === into) ?? tags[0]);
</script>

<section class="tag-merge" aria-label="Merge tags">
	<Heading level={2} size="subtitle">Merge {tags.length} tags</Heading>
	<ul class="picked">
		{#each tags as tag (tag.key)}
			<li class:into={tag.key === target?.key}>#{tag.name}{#if uses(tag.use)}<span class="uses">{uses(tag.use)}</span>{/if}</li>
		{/each}
	</ul>
	<div class="into">
		<span>Into</span>
		<ChoiceMenu label="Merge into" text align="start" {choices} value={target?.key ?? ''} onchange={oninto} />
	</div>
	<div class="foot">
		<Button variant="quiet" onclick={oncancel}>Cancel</Button>
		<Button variant="primary" onclick={onmerge}>Merge</Button>
	</div>
</section>

<style>
	.tag-merge {
		display: grid;
		gap: var(--space-4);
		align-content: start;
	}

	.picked {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.picked li {
		display: flex;
		gap: var(--space-2);
		align-items: baseline;
	}

	.picked li.into {
		font-weight: 600;
	}

	.uses {
		color: var(--text-muted);
		font-size: var(--fs-sm);
		font-weight: normal;
		font-variant-numeric: tabular-nums;
	}

	.into {
		display: flex;
		gap: var(--space-2);
		align-items: center;
	}

	.foot {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>
