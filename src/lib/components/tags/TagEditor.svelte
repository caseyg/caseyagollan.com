<script lang="ts">
	import { Button, Icon, SortableTree, TextField } from '$lib/components/ui';
	import {
		addTag,
		arrangeTags,
		describeTag,
		MAX_TAG_DEPTH,
		removeTag,
		renameTag,
		setTagHidden,
		tagEntry,
		tagKey,
		usesFor,
		type TagTree,
		type TagUse
	} from '$lib/tag-tree';
	import TagDetails from './TagDetails.svelte';

	interface Props {
		/** Every tag, organized or not, in reading order. */
		value: TagTree;
		/** Posts and drafts per lower-case tag, as the page was loaded. */
		uses: Record<string, TagUse>;
		/** How each counted tag is written. */
		names: Record<string, string>;
		/** Tags with a page of their own, by lower-case tag. */
		pages?: string[];
		/** The tag selected to begin with. */
		initial?: string | null;
	}

	let { value = $bindable(), uses, names, pages = [], initial = null }: Props = $props();

	// svelte-ignore state_referenced_locally
	let selected = $state<string | null>(initial);
	let adding = $state('');

	const now = $derived(usesFor(value, uses, names));
	const rows = $derived(value.tags.map((tag) => ({ key: tagKey(tag.name), depth: tag.depth })));
	const hidden = $derived(new Set(value.hidden));
	const chosen = $derived(selected ? tagEntry(value, selected) : undefined);
	const withPages = $derived(new Set(pages));

	function add(event?: Event) {
		event?.preventDefault();
		const name = adding.trim();
		if (!name) return;
		value = addTag(value, name);
		selected = tagKey(name);
		adding = '';
	}

	const count = (use: TagUse | undefined) => (use ? use.posts : 0);
</script>

<div class="tag-editor">
	<form class="add" onsubmit={add}>
		<TextField label="New tag" hideLabel placeholder="New tag" bind:value={adding} />
		<Button type="submit" icon="plus" disabled={!adding.trim()}>Add</Button>
	</form>

	<div class="panes" class:open={!!chosen}>
		<div class="tree">
			<SortableTree
				label="Tags"
				{rows}
				value={selected}
				maxDepth={MAX_TAG_DEPTH}
				onrows={(next) => (value = arrangeTags(value, next))}
				onselect={(key) => (selected = key)}
			>
				{#snippet row(key)}
					{@const tag = tagEntry(value, key)}
					{@const use = now[key]}
					<span class="handle" data-drag-handle aria-hidden="true"><Icon name="grip" size={16} /></span>
					<span class="name" class:faint={!count(use)}>{tag?.name ?? key}</span>
					{#if hidden.has(key)}<span class="mark" title="Hidden from menus"><Icon name="eye" size={14} /></span>{/if}
					{#if tag?.description}<span class="mark" title="Has a description"><Icon name="text" size={14} /></span>{/if}
					<span class="counts">
						{#if use?.posts}<span>{use.posts}</span>{/if}
						{#if use?.drafts}<span class="drafts" title="{use.drafts} {use.drafts === 1 ? 'draft' : 'drafts'}"><Icon name="drafts" size={14} />{use.drafts}</span>{/if}
					</span>
				{/snippet}
			</SortableTree>
		</div>

		{#if chosen && selected}
			{@const key = selected}
			{@const use = now[key]}
			<div class="details">
				<div class="close"><Button variant="icon" icon="close" label="Close" onclick={() => (selected = null)} /></div>
				<TagDetails
					name={chosen.name}
					description={chosen.description}
					hidden={hidden.has(key)}
					{use}
					href={withPages.has(key) ? `/tags/${key}/` : undefined}
					onrename={(name) => {
						value = renameTag(value, chosen.name, name);
						selected = tagKey(name);
					}}
					ondescribe={(text) => (value = describeTag(value, key, text))}
					onhide={(on) => (value = setTagHidden(value, key, on))}
					onremove={use?.posts || use?.drafts
						? undefined
						: () => {
								value = removeTag(value, key);
								selected = null;
							}}
				/>
			</div>
		{/if}
	</div>
</div>

<style>
	.tag-editor {
		display: grid;
		gap: var(--space-5);
	}

	.add {
		display: flex;
		gap: var(--space-2);
		align-items: center;
		max-width: 28rem;
	}

	.add :global(.text-field) {
		flex: 1;
	}

	.tag-editor {
		container-type: inline-size;
	}

	.panes {
		display: grid;
		gap: var(--space-6);
		align-items: start;
	}

	@container (min-width: 44rem) {
		.panes.open {
			grid-template-columns: minmax(0, 1fr) minmax(18rem, 26rem);
		}

		.details {
			position: sticky;
			top: var(--space-6);
		}
	}

	.close {
		display: none;
	}

	@container (max-width: 43.99rem) {
		/* On a narrow screen the chosen tag's details rise from the bottom, over the list. */
		.panes.open {
			padding-block-end: 50dvh;
		}

		.details {
			position: fixed;
			inset: auto 0 0 0;
			z-index: 2;
			max-height: 50dvh;
			overflow-y: auto;
			padding: var(--space-3) var(--space-4) calc(var(--space-4) + env(safe-area-inset-bottom));
			background: var(--bg-primary);
			border-block-start: 1px solid var(--border);
			box-shadow: 0 -0.75rem 2rem rgb(0 0 0 / 0.3);
		}

		.close {
			display: flex;
			justify-content: flex-end;
		}
	}

	.handle {
		display: inline-flex;
		color: var(--text-muted);
		cursor: grab;
		padding: var(--space-1);
		margin-inline-start: calc(-1 * var(--space-1));
	}

	.name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.name.faint {
		color: var(--text-secondary);
	}

	.mark {
		display: inline-flex;
		color: var(--text-muted);
	}

	.counts {
		display: inline-flex;
		gap: var(--space-2);
		margin-inline-start: auto;
		color: var(--text-muted);
		font-size: var(--fs-sm);
		font-variant-numeric: tabular-nums;
	}

	.drafts {
		display: inline-flex;
		align-items: center;
		gap: 2px;
	}
</style>
