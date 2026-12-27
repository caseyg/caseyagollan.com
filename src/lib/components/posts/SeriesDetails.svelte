<script lang="ts">
	import { untrack } from 'svelte';
	import { Popover, TagsField, TextField } from '$lib/components/ui';
	import { tagKey, type TagChange } from '$lib/tag-tree';

	interface Props {
		/** The series, by its tag. */
		tag: string;
		/** Markdown. */
		description?: string;
		subtags?: string[];
		/** The tag it is directly under. */
		parent?: string | null;
		/** Tags to offer. */
		suggestions?: string[];
		/** What it opens beside. */
		anchor?: HTMLElement | { x: number; y: number } | null;
		open?: boolean;
		/** Each change as it is made: only the field that changed. */
		onchange?: (change: TagChange) => void;
	}

	let { tag, description = '', subtags = [], parent = null, suggestions = [], anchor, open = $bindable(false), onchange }: Props = $props();

	// The fields hold what is typed; the tree they change may write it differently.
	let words = $state(untrack(() => description));
	let holds = $state(untrack(() => subtags));
	let under = $state(untrack(() => (parent ? [parent] : [])));
	const others = $derived(suggestions.filter((one) => tagKey(one) !== tagKey(tag)));
</script>

<!-- What a series' tag says and where it sits, opened from its line in the outliner of every series. -->
<Popover label="#{tag}" hideTitle={false} {anchor} bind:open panelClass="series-details-panel" initialFocus="textarea">
	<div class="series-details">
		<TextField label="Description" hideLabel placeholder="Description" multiline bind:value={() => words, (next) => { words = next; onchange?.({ tag, description: next.trim() }); }} />
		<TagsField label="Subtags" placeholder="Subtags" icon="hash" bind:value={() => holds, (next) => { holds = next; onchange?.({ tag, children: next }); }} suggestions={others} />
		<TagsField label="Under" placeholder="Under" icon="outdent" bind:value={() => under, (next) => { under = next.slice(-1); onchange?.({ tag, parent: under[0] ?? null }); }} suggestions={others.filter((one) => !holds.some((sub) => tagKey(sub) === tagKey(one)))} />
	</div>
</Popover>

<style>
	:global(.series-details-panel) {
		box-sizing: border-box;
		width: min(24rem, calc(100vw - 2 * var(--space-4)));
	}

	.series-details {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);
		padding: var(--space-2);
	}

	.series-details :global(.text-field) {
		margin: 0;
	}
</style>
