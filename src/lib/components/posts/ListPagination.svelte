<script lang="ts">
	import { Pagination } from '$lib/components/ui';
	import { facetsHref, type Facets } from '$lib/posts-filter';

	interface Props {
		/** A long list's pages; left out when the page holds every post. */
		pages?: { facets: Facets; totalPages: number };
	}

	let { pages }: Props = $props();
</script>

<!-- Under a tag's, type's or year's posts, for a browser without script, which can't scroll on to the older ones: they are pages of the filtered feed. -->
{#if pages}
	<Pagination label="Posts pagination" page={1} totalPages={pages.totalPages} href={(page) => facetsHref(pages.facets, page)} />
{/if}
