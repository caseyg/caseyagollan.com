<script lang="ts">
	import { Button } from '$lib/components/ui';

	interface Props {
		/** The table's id: it is framed from this site, as the post frames it. */
		table: string;
		/** Shows its control, and lets the table inside be panned and zoomed. */
		selected?: boolean;
		/** What the frame shows, where it isn't the table from this site: stories pass a stand-in. */
		src?: string;
		onselect?: () => void;
		onremove?: () => void;
	}

	let { table, selected = false, src, onselect, onremove }: Props = $props();

	const href = $derived(`/tables/${table}/`);
</script>

<!-- A table in a post being written, as the post will show it (`Prose` styles `.embed-table`). A click selects it rather than moving the table; once selected the table itself answers. -->
<div class="embed embed-table editable-embed" class:selected contenteditable="false">
	{#if selected}
		<div class="controls" role="toolbar" aria-label="Table">
			<Button size="sm" variant="quiet" onclick={() => onremove?.()}>Remove</Button>
		</div>
	{/if}
	<div class="frame">
		<iframe src={src ?? `${href}embed`} title="A table by Casey Gollan" loading="lazy"></iframe>
		<button type="button" class="cover" aria-label="Select table" onclick={() => onselect?.()}></button>
	</div>
	<p class="embed-caption"><a {href} target="_blank" rel="noopener">Open the table</a></p>
</div>

<style>
	.editable-embed {
		position: relative;
		/* A column, so the whitespace around the parts never adds a line in the editor. */
		display: flex;
		flex-direction: column;
	}

	.frame {
		position: relative;
		display: flex;
		flex-direction: column;
	}

	/* Its border inside its width, so the editor's edge doesn't cut it. */
	.frame :global(iframe) {
		box-sizing: border-box;
	}

	.cover {
		position: absolute;
		inset: 0;
		width: 100%;
		padding: 0;
		border: 0;
		background: transparent;
		cursor: pointer;
	}

	/* Selected, the table underneath takes the pointer; the cover stays in the page so focus doesn't leave the editor. */
	.selected .cover {
		pointer-events: none;
	}

	.selected .frame :global(iframe) {
		outline: 2px solid var(--text-primary);
		outline-offset: -2px;
	}

	.controls {
		position: absolute;
		bottom: 100%;
		right: 0;
		z-index: var(--z-menu);
		display: flex;
		align-items: center;
		gap: var(--space-1);
		width: max-content;
		margin-bottom: var(--space-2);
		padding: var(--space-1);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg-primary);
		font-size: var(--fs-sm);
	}
</style>
