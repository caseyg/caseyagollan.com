<script lang="ts">
	import { SegmentedPill } from '$lib/components/ui';
	import { facetsHref, OWN_LABEL, type Facets } from '$lib/posts-filter';

	interface Props {
		/** The filters the feed is showing; the switch keeps them and turns only "by Casey" on or off. */
		facets?: Partial<Facets>;
		/** Where each choice leads, for a page other than the feed. */
		href?: (own: boolean) => string;
		/** On a row of its own, at the end, over a list of posts. */
		row?: boolean;
	}

	let { facets = {}, href = (own) => facetsHref({ ...facets, own: own || undefined }), row = false }: Props = $props();

	const own = $derived(!!facets.own);
</script>

<!--
	Whose posts the feed shows: everything, with the likes and reposts brought back from elsewhere,
	or only what Casey wrote. Two links, so each view has an address of its own (`?by=casey`).
-->
{#snippet pill()}
	<SegmentedPill
		label="Whose posts"
		size="md"
		tone="quiet"
		segments={[
			{ label: 'Everything', href: href(false), current: !own },
			{ label: OWN_LABEL, href: href(true), current: own }
		]}
	/>
{/snippet}

{#if row}<div class="row">{@render pill()}</div>{:else}{@render pill()}{/if}

<style>
	.row {
		display: flex;
		justify-content: flex-end;
		margin-block-end: var(--space-3);
	}
</style>
