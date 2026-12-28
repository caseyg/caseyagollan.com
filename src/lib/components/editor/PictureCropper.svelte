<script lang="ts">
	import type { ImageSize } from '$lib/image-size';
	import type { Upload } from '$lib/inline-image';
	import { rememberMediaSize } from '$lib/media-sizes';
	import { cutFrom, rememberCut, type CroppedPicture, type ImageCrop } from '$lib/picture-crop';
	import CropDialog from '$lib/components/ui/CropDialog.svelte';

	interface Props {
		/** Sends the cropped picture to the site's media. */
		upload: Upload;
	}
	let { upload }: Props = $props();

	let open = $state(false);
	let picture = $state<{ src: string; crop?: ImageCrop }>({ src: '' });
	let put: (src: string, size: ImageSize) => void = () => {};

	/** Crops the picture at `src`. One cropped here before opens as it was before, with that crop to change. */
	export function crop(src: string, then: typeof put) {
		picture = cutFrom(src) ?? { src };
		put = then;
		open = true;
	}

	async function save(cropped: CroppedPicture | null, crop: ImageCrop) {
		const size = cropped ?? { width: crop.width, height: crop.height };
		const src = cropped ? await upload(cropped.file) : picture.src;
		if (cropped) rememberCut(src, { src: picture.src, crop });
		rememberMediaSize(src, size);
		put(src, { width: size.width, height: size.height });
	}
</script>

<!-- Cropping for a post being written: the dialog, and the upload of what is cut. -->
<CropDialog bind:open src={picture.src} crop={picture.crop} onsave={save} />
