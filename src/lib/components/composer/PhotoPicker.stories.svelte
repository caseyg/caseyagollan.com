<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import PhotoPicker from './PhotoPicker.svelte';
	import { SAMPLE_PHOTOS } from '$lib/storybook/sample-photos';

	/**
	 * The image button of one post in a thread. It opens every photo of the post: pressing one
	 * puts it on this thread post (a tick), pressing it again takes it off. A photo on another
	 * post of the thread carries that post's number and moves here. It is how photos are placed
	 * without dragging, as on a phone.
	 */
	const { Story } = defineMeta({ title: 'Composer/PhotoPicker', component: PhotoPicker, tags: ['!autodocs'], parameters: { docs: { story: { height: '260px' } } } });
</script>

<script lang="ts">
	// Where each photo is in a thread of three posts; this picker belongs to post 2.
	let at = $state<(number | undefined)[]>([0, 1, undefined, 2, undefined]);
	const choices = $derived(SAMPLE_PHOTOS.map((photo, index) => ({ ...photo, here: at[index] === 1, elsewhere: at[index] !== undefined && at[index] !== 1 ? at[index]! + 1 : undefined })));
	const toggle = (url: string, here: boolean) => { const index = SAMPLE_PHOTOS.findIndex(photo => photo.url === url); at[index] = here ? undefined : 1; };
	const full = SAMPLE_PHOTOS.map((photo, index) => ({ ...photo, here: index < 4, disabled: index >= 4 }));
</script>

<Story asChild name="Choosing for post 2">
	<PhotoPicker photos={choices} place="post 2" ontoggle={toggle} open />
</Story>

<Story asChild name="Post is full">
	<PhotoPicker photos={full} place="post 1" ontoggle={() => {}} open />
</Story>
