<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import Button from './Button.svelte';
	import CropDialog from './CropDialog.svelte';

	const { Story } = defineMeta({ title: 'Primitives/CropDialog', component: CropDialog, parameters: { docs: { story: { height: '640px' } } } });
</script>

<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { CroppedPicture, ImageCrop } from '$lib/picture-crop';

	// Beside the page: the published Storybook sits under /storybook/.
	const original = 'author-avatar.webp';
	let open = $state(false);
	let failing = $state(false);
	let shown = $state(original);
	let from = $state<ImageCrop>();
	const save = (cropped: CroppedPicture | null, crop: ImageCrop) => {
		if (shown !== original) URL.revokeObjectURL(shown);
		shown = cropped ? URL.createObjectURL(cropped.file) : original;
		from = crop;
	};
	onDestroy(() => { if (shown !== original) URL.revokeObjectURL(shown); });
</script>

<!-- Drag the corners or edges, or the crop itself; arrow keys move whichever is focused. Cropping again starts from the last crop. -->
<Story asChild name="Crop">
	<p><Button icon="crop" onclick={() => (open = true)}>Crop…</Button></p>
	<img src={shown} alt="Casey's avatar" style="max-width: 20rem" />
	<CropDialog bind:open src={original} crop={from} onsave={save} />
</Story>

<!-- When the cropped picture can't be saved the dialog stays open and says why. -->
<Story asChild name="Failed">
	<p><Button icon="crop" onclick={() => (failing = true)}>Crop…</Button></p>
	<CropDialog bind:open={failing} src={original} onsave={() => { throw new Error('The upload failed.'); }} />
</Story>
