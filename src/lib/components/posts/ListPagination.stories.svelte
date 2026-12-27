<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ListPagination from './ListPagination.svelte';

	const { Story } = defineMeta({ title: 'Posts/ListPagination', component: ListPagination, tags: ['!autodocs'], parameters: { layout: 'padded' } });
</script>

<!-- Under a long tag, type or year: Older goes to page 2 of the filtered feed. -->
<Story name="Tag" args={{ pages: { facets: { types: [], tags: ['mastodon'], years: [] }, totalPages: 46 } }} />
<Story name="Photos" args={{ pages: { facets: { types: ['photo'], tags: [], years: [] }, totalPages: 5 } }} />
