<script lang="ts">
	import type { Upload } from '$lib/inline-image';
	import { mediaSize, rememberMediaSize } from '$lib/media-sizes';
	import { rememberTrim, trimmedFrom, type Trim } from '$lib/video-trim';

	interface Props {
		/** Sends the trimmed video to the site's media. */
		upload: Upload;
		/** Puts one video in another's place in the post. What was at a moment is `later` seconds further on in the new one, which is `length` seconds long. */
		onreplace: (from: string, to: string, later: number, length: number) => void;
	}
	let { upload, onreplace }: Props = $props();

	let open = $state(false);
	// The video in the post, and the one it was cut from.
	let shown = $state('');
	let video = $state<{ src: string; trim?: Trim }>({ src: '' });
	let TrimDialog = $state.raw<typeof import('$lib/components/ui/TrimDialog.svelte').default>();

	/** Trims the video at `src`. One trimmed here before opens whole, with its cuts where they were left. */
	export async function trim(src: string) {
		TrimDialog ??= (await import('$lib/components/ui/TrimDialog.svelte')).default;
		shown = src;
		video = trimmedFrom(src) ?? { src };
		open = true;
	}

	async function save(file: File | null, trim: Trim, length: number) {
		const src = file ? await upload(file) : video.src;
		if (src === shown) return;
		const size = mediaSize(shown);
		if (size) rememberMediaSize(src, size);
		const before = video.trim?.start ?? 0;
		if (file) rememberTrim(src, { src: video.src, trim });
		onreplace(shown, src, before - (file ? trim.start : 0), file ? trim.end - trim.start : length);
	}
</script>

<!-- Trimming a video of a post being written: the dialog, loaded when first asked for, and the upload of what is kept. -->
{#if TrimDialog}<TrimDialog bind:open src={video.src} trim={video.trim} onsave={save} />{/if}
