<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import BookmarkVideo from './BookmarkVideo.svelte';

	const { Story } = defineMeta({ title: 'Posts/BookmarkVideo', component: BookmarkVideo });
	const imageSizes = { 'https://www.youtube.com/embed/qFvdKk6u3Ao': { timeline: 'dfa2dd6bf3c2c7ff' }, 'https://player.vimeo.com/video/3514904': { timeline: 'dfa2dd6bf3c2c7ff' } };
</script>

<!-- The strip is another film's, stretched to this one's length. -->
<Story name="YouTube" args={{ post: { type: 'bookmark', content: '', bookmarkOf: 'https://www.youtube.com/watch?v=qFvdKk6u3Ao', imageSizes } }} />

<Story name="Vimeo" args={{ post: { type: 'bookmark', content: '', bookmarkOf: 'https://vimeo.com/3514904', imageSizes } }} />
