<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import { mediaHref } from '$lib/media-gallery';
	import FeedScope from './FeedScope.svelte';

	const { Story } = defineMeta({ title: 'Posts/FeedScope', component: FeedScope, tags: ['!autodocs'], parameters: { layout: 'centered' } });
</script>

<!-- Over the feed on /posts: everything, or only what Casey wrote (no likes or plain reposts). -->
<Story name="Everything" />
<Story name="by Casey" args={{ facets: { own: true } }} />
<!-- Over another page: the links are that page's own. -->
<Story name="All images" args={{ href: (own: boolean) => mediaHref('images', own) }} />
<!-- It keeps the other filters: here the links stay within notes from 2026. -->
<Story name="With other filters" args={{ facets: { types: ['note'], years: ['2026'], own: true } }} />
