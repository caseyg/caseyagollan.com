<script lang="ts">
	import { SegmentedPill } from '$lib/components/ui';
	import { facetsHref, OWN_LABEL, type Facets } from '$lib/posts-filter';

	interface Props {
		/** The filters the feed is showing; the switch keeps them and turns only "by Casey" on or off. */
		facets?: Partial<Facets>;
	}

	let { facets = {} }: Props = $props();

	const own = $derived(!!facets.own);
</script>

<!--
	Whose posts the feed shows: everything, with the likes and reposts brought back from elsewhere,
	or only what Casey wrote. Two links, so each view has an address of its own (`?by=casey`).
-->
<SegmentedPill
	label="Whose posts"
	size="md"
	tone="quiet"
	segments={[
		{ label: 'Everything', href: facetsHref({ ...facets, own: undefined }), current: !own },
		{ label: OWN_LABEL, href: facetsHref({ ...facets, own: true }), current: own }
	]}
/>
