<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import FeedMenu from './FeedMenu.svelte';
	import { typeFeeds } from '$lib/feeds';
	import { subscribeStandIn } from '$lib/components/ui/subscribeStandIn';

	const openIt = async ({ canvasElement }: { canvasElement: HTMLElement }) => canvasElement.querySelector<HTMLElement>('.feed-menu-trigger')?.click();

	const { Story } = defineMeta({
		title: 'Posts/FeedMenu',
		component: FeedMenu,
		parameters: { docs: { story: { height: '420px' } }, layout: 'centered' },
		args: { submit: subscribeStandIn }
	});
</script>

<!-- The Subscribe control pinned beside the trail on /posts, type and tag pages (PageHeader `pinned`). Icon only on a phone. -->
<Story name="Default" />

<!-- Email or Standard.site first (SubscribeForm), then RSS, Atom and JSON Feed. -->
<Story name="Open" play={openIt} />

<!-- Feeds only, where email signup is not wanted. -->
<Story name="Feeds only" args={{ email: false }} play={openIt} />

<Story name="One feed" args={{ feeds: [{ path: '/feed.xml', label: 'RSS', mime: 'application/rss+xml', icon: 'rss' }], label: 'Follow' }} play={openIt} />

<!-- On a post type or tag page: that page's own feeds, under /type/photos/. -->
<Story name="Photos feeds" args={{ feeds: typeFeeds('photos'), scope: 'photos' }} play={openIt} />
