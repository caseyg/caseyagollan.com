<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import FeedScope from './FeedScope.svelte';

	const { Story } = defineMeta({ title: 'Posts/FeedScope', component: FeedScope, tags: ['!autodocs'], parameters: { layout: 'centered' } });
</script>

<!-- Over the feed on /posts: everything, or only what Casey wrote (no likes or plain reposts). -->
<Story name="Everything" />
<Story name="By Casey" args={{ facets: { own: true } }} />
<!-- It keeps the other filters: here the links stay within notes from 2026. -->
<Story name="With other filters" args={{ facets: { types: ['note'], years: ['2026'], own: true } }} />
