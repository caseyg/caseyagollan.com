<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ThreadPhotos from './ThreadPhotos.svelte';
	import { SAMPLE_PHOTOS } from '$lib/storybook/sample-photos';
	import { PHOTO_DRAG_TYPE } from '$lib/thread-photos';

	/**
	 * The photos on one post of a thread, small enough to sit under its text. The badge opens a
	 * photo larger with its alt text (ALT once it has some, +ALT while it has none), ✕ takes it
	 * off the post, and with `dragType` each can be dragged onto another post.
	 */
	const { Story } = defineMeta({ title: 'Composer/ThreadPhotos', component: ThreadPhotos, tags: ['!autodocs'] });
</script>

<script lang="ts">
	let photos = $state(SAMPLE_PHOTOS.slice(0, 3).map(photo => ({ ...photo })));
	let long = $state([{ ...SAMPLE_PHOTOS[0], alt: 'A long description of the harbour. '.repeat(45) }]);
</script>

<Story asChild name="On a post">
	<ThreadPhotos {photos} place="post 2" dragType={PHOTO_DRAG_TYPE} altLimit={1500}
		onalt={(url, alt) => { photos = photos.map(photo => photo.url === url ? { ...photo, alt } : photo); }}
		onremove={(url) => { photos = photos.filter(photo => photo.url !== url); }} />
</Story>

<Story asChild name="Read only">
	<ThreadPhotos photos={SAMPLE_PHOTOS.slice(0, 2)} />
</Story>

<Story asChild name="Alt text past the limit">
	<ThreadPhotos photos={long} altLimit={1500} onalt={(url, alt) => { long = long.map(photo => photo.url === url ? { ...photo, alt } : photo); }} />
</Story>
