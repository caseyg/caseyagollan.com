<script lang="ts">
	import { untrack } from 'svelte';
	import { mediaUpload } from '$lib/inline-image';
	import type { WatchSending } from '$lib/media-pieces';
	import { mediaSize, rememberMediaSize } from '$lib/media-sizes';
	import { rememberTrim, trimmedFrom, type Trim } from '$lib/video-trim';

	interface Props {
		/** Lets the trimmed video be sent to the site's media. */
		csrf: string;
		/** Puts one video in another's place in the post. What was at a moment is `later` seconds further on in the new one, which is `length` seconds long. */
		onreplace: (from: string, to: string, later: number, length: number) => void;
	}
	let { csrf, onreplace }: Props = $props();

	// A large one goes up in pieces, whose progress the dialog shows; closing it stops them.
	let watch: WatchSending | undefined;
	const upload = untrack(() => mediaUpload(csrf, fetch, (sending, over) => watch?.(sending, over)));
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

	async function save(file: File | null, trim: Trim, length: number, { signal, onprogress }: { signal: AbortSignal; onprogress: (part: number) => void }) {
		watch = (sending, over) => {
			if (over) return;
			if (signal.aborted) sending.stop();
			else signal.onabort = sending.stop;
			onprogress(sending.sent / sending.size);
		};
		const from = shown;
		const src = file ? await upload(file) : video.src;
		// Closed while it was being sent: the post keeps the video it has.
		if (src === from || signal.aborted) return;
		const size = mediaSize(shown);
		if (size) rememberMediaSize(src, size);
		const before = video.trim?.start ?? 0;
		if (file) rememberTrim(src, { src: video.src, trim });
		onreplace(shown, src, before - (file ? trim.start : 0), file ? trim.end - trim.start : length);
	}
</script>

<!-- Trimming a video of a post being written: the dialog, loaded when first asked for, and the upload of what is kept. -->
{#if TrimDialog}<TrimDialog bind:open src={video.src} trim={video.trim} onsave={save} />{/if}
