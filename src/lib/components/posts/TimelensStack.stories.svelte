<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import type { GalleryItem } from '$lib/media-gallery';
	import TIMELINES from '$lib/data/timelens.json';
	import TimelensStack from './TimelensStack.svelte';

	const { Story } = defineMeta({ title: 'Posts/TimelensStack', component: TimelensStack, tags: ['!autodocs'], parameters: { layout: 'padded' } });
	const items: GalleryItem[] = Object.entries(TIMELINES).slice(0, 12).map(([video, timeline], i) => ({ video, timeline, href: '#', date: `2026-12-${28 - i}`, ...(i % 2 ? { by: 'Someone Else' } : {}) }));
</script>

<!-- Point along a strip for that moment's frame and the video's date. -->
<Story name="Default" args={{ items, label: 'Videos' }} />
<Story name="Phone" args={{ items, label: 'Videos' }} parameters={{ viewport: { defaultViewport: 'mobile1' } }} />
