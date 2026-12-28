<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import MediaBar from './MediaBar.svelte';

	const { Story } = defineMeta({ title: 'Posts/MediaBar', component: MediaBar, tags: ['!autodocs'], parameters: { layout: 'padded' } });
</script>

<!-- Over /type/photos and /type/videos: the posts that are a photo or a video. -->
<Story name="Photos" args={{ current: 'photo' }} />
<Story name="Videos" args={{ current: 'video' }} />
<!-- Over every image or video in any post, where whose they are can be chosen too. -->
<Story name="All images" args={{ current: 'images' }} />
<Story name="All videos by Casey" args={{ current: 'videos', own: true }} />
<!-- Where some of the videos have a timelens, they can be shown by those. -->
<Story name="Videos with timelenses" args={{ current: 'videos', view: 'timelens', onview: () => {} }} />
<Story name="Phone" args={{ current: 'images' }} parameters={{ viewport: { defaultViewport: 'mobile1' } }} />
