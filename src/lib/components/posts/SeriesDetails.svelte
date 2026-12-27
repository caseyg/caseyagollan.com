<script lang="ts">
	import { untrack } from 'svelte';
	import { Popover, TagsField } from '$lib/components/ui';
	import { tagKey, type TagChange } from '$lib/tag-tree';

	interface Props {
		/** The series, by its tag. */
		tag: string;
		/** What it is called, when that is about to change. */
		name?: string;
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

	let { tag, name = tag, subtags = [], parent = null, suggestions = [], anchor, open = $bindable(false), onchange }: Props = $props();

	// The fields hold what is typed; the tree they change may write it differently.
	let holds = $state(untrack(() => subtags));
	let under = $state(untrack(() => (parent ? [parent] : [])));
	const others = $derived(suggestions.filter((one) => tagKey(one) !== tagKey(name)));
</script>

<!-- Where a series' tag sits, the tags under it and the one it is under, opened from its line in the outliner of every series. -->
<Popover label="#{name}" hideTitle={false} {anchor} bind:open panelClass="series-details-panel">
	<div class="series-details">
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
</style>
