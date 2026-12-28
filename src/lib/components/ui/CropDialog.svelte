<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/svelte/dialog';
	import { ImageCropper, ImageCropperGrid, ImageCropperHandle, ImageCropperImage, ImageCropperSelection, ImageCropperViewport } from '@ui-sdk/svelte/image-cropper';
	import type { ImageSize } from '$lib/image-size';
	import { cropPicture, isWhole, type CroppedPicture, type ImageCrop } from '$lib/picture-crop';
	import Notice from './Notice.svelte';
	import SegmentedPill from './SegmentedPill.svelte';
	import Spinner from './Spinner.svelte';
	// The answers are drawn as buttons, whose styles live with Button.
	import './Button.svelte';

	interface Props {
		open?: boolean;
		/** The picture to crop. */
		src: string;
		/** The crop to start from; the whole picture without one. */
		crop?: ImageCrop;
		/** Done: given the cropped file, or null when the whole picture was left. The dialog waits for it, and says so when it fails. */
		onsave: (cropped: CroppedPicture | null, crop: ImageCrop) => unknown;
	}

	let { open = $bindable(false), src, crop: from, onsave }: Props = $props();

	const HANDLES = ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw'] as const;
	const SHAPES = [
		{ value: 'free', label: 'Free' }, { value: 'original', label: 'Original' }, { value: '1', label: 'Square' },
		{ value: String(4 / 3), label: '4:3' }, { value: String(16 / 9), label: '16:9' }
	];

	let picture = $state<ImageSize & { blob: Blob; url: string }>();
	let crop = $state<ImageCrop>();
	let shape = $state('free');
	let error = $state('');
	let busy = $state(false);
	const ratio = $derived(shape === 'free' || !picture ? undefined : shape === 'original' ? picture.width / picture.height : Number(shape));

	/** The picture's file. One the browser holds from drawing it on the page, without leave to read it, is asked for again. */
	async function read(address: string): Promise<Blob> {
		const ask = async (cache: RequestCache) => {
			const response = await fetch(address, { cache, credentials: 'same-origin' });
			if (!response.ok) throw new Error(String(response.status));
			return response.blob();
		};
		return ask('default').catch(() => ask('reload'));
	}

	// The picture stays drawn while the dialog fades out, so it is let go of when the next one opens.
	let shownUrl = '';
	function forget() {
		picture = undefined;
		if (shownUrl) URL.revokeObjectURL(shownUrl);
		shownUrl = '';
	}
	onDestroy(forget);

	$effect(() => {
		if (!open || !src) return;
		let url = '', current = true;
		forget();
		crop = undefined;
		shape = 'free';
		error = '';
		void (async () => {
			try {
				const blob = await read(src);
				const image = new Image();
				url = image.src = URL.createObjectURL(blob);
				await image.decode();
				const { naturalWidth: width, naturalHeight: height } = image;
				if (!current) { URL.revokeObjectURL(url); return; }
				shownUrl = url;
				crop = from ? untrack(() => $state.snapshot(from!)) : { x: 0, y: 0, width, height };
				picture = { blob, url, width, height };
			} catch { if (current) error = 'This picture could not be opened.'; }
		})();
		return () => { current = false; };
	});

	async function done() {
		if (!picture || !crop || busy) return;
		busy = true;
		error = '';
		const chosen = $state.snapshot(crop);
		try {
			await onsave(isWhole(chosen, picture) ? null : await cropPicture(picture.blob, chosen), chosen);
			open = false;
		} catch (cause) { error = cause instanceof Error && cause.message ? cause.message : 'The picture could not be cropped.'; }
		finally { busy = false; }
	}
</script>

<!--
	Crops a picture, on ui-sdk's Dialog and Image Cropper: drag the corners or edges, or the crop
	itself; arrow keys move whichever is focused. Open it from code with `bind:open`.
-->
<Dialog bind:open>
	<DialogBackdrop class="crop-dialog-backdrop" />
	<DialogContent class="crop-dialog">
		<DialogTitle class="visually-hidden">Crop</DialogTitle>
		<div class="stage">
			{#each picture ? [picture] : [] as shown (shown.url)}
				<ImageCropper class="cropper" src={shown.url} bind:crop aspectRatio={ratio} minWidth={Math.min(32, shown.width)} minHeight={Math.min(32, shown.height)} disabled={busy}>
					<ImageCropperViewport class="crop-viewport">
						<ImageCropperImage alt="" />
						<ImageCropperSelection class="crop-selection">
							<ImageCropperGrid class="crop-grid" />
							{#each HANDLES as position (position)}<ImageCropperHandle {position} class="crop-handle crop-handle--{position}" />{/each}
						</ImageCropperSelection>
					</ImageCropperViewport>
				</ImageCropper>
			{/each}
			{#if busy || (!picture && !error)}<Spinner over label={busy ? 'Saving' : 'Opening'} />{/if}
		</div>
		{#if error}<Notice tone="error">{error}</Notice>{/if}
		<div class="crop-foot">
			<SegmentedPill label="Shape" size="sm" segments={SHAPES} bind:value={shape} />
			<div class="crop-answers">
				<DialogClose class="button button--secondary button--md">Cancel</DialogClose>
				<button type="button" class="button button--primary button--md" disabled={!picture || busy} onclick={done}>Done</button>
			</div>
		</div>
	</DialogContent>
</Dialog>

<style>
	:global(.crop-dialog-backdrop) {
		position: fixed;
		inset: 0;
		background: rgb(0 0 0 / 0.35);
		transition: opacity 150ms var(--ease-out);
	}

	:global(.crop-dialog) {
		position: fixed;
		inset: 0;
		box-sizing: border-box;
		width: min(48rem, calc(100vw - 2 * var(--space-3)));
		max-width: none;
		height: fit-content;
		max-height: calc(100dvh - 2 * var(--space-3));
		margin: auto;
		padding: var(--space-3);
		overflow: auto;
		/* A drag that runs out of room here never scrolls the page behind. */
		overscroll-behavior: contain;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--bg-primary);
		color: var(--text-primary);
		font-size: var(--fs-base);
		line-height: var(--lh-normal);
		box-shadow: 0 1rem 3rem rgb(0 0 0 / 0.35);
		transition: opacity 150ms var(--ease-out), scale 150ms var(--ease-out);
	}

	:global(.crop-dialog-backdrop:is([data-starting-style], [data-ending-style])),
	:global(.crop-dialog:is([data-starting-style], [data-ending-style])) {
		opacity: 0;
	}

	:global(.crop-dialog:is([data-starting-style], [data-ending-style])) {
		scale: 0.97;
	}

	/* The same height whatever the picture, so nothing moves when it opens. */
	.stage {
		position: relative;
		block-size: min(62dvh, 34rem);
		border-radius: var(--radius-sm);
		background: var(--surface-sunken);
	}

	.stage :global(:is(.cropper, .crop-viewport)) {
		block-size: 100%;
		inline-size: 100%;
	}

	.stage :global(.crop-viewport) {
		box-sizing: border-box;
		/* Room for a finger around the handles at the picture's edges. */
		padding: var(--space-4);
		border-radius: inherit;
	}

	.stage :global(.crop-selection) {
		outline: 1px solid white;
		box-shadow: 0 0 0 100vmax rgb(0 0 0 / 0.5);
	}

	.stage :global(.crop-selection:focus-visible) {
		outline: 3px solid white;
	}

	.stage :global(.crop-grid) {
		opacity: 0;
		background:
			linear-gradient(white, white) 33.33% 0 / 1px 100% no-repeat, linear-gradient(white, white) 66.67% 0 / 1px 100% no-repeat,
			linear-gradient(white, white) 0 33.33% / 100% 1px no-repeat, linear-gradient(white, white) 0 66.67% / 100% 1px no-repeat;
		transition: opacity var(--duration) var(--ease);
	}

	.stage :global(.crop-grid[data-dragging]) {
		opacity: 0.5;
	}

	/* Each is a finger wide around a small mark on the crop's edge. */
	.stage :global(.crop-handle) {
		position: absolute;
		display: grid;
		place-items: center;
		inline-size: 2rem;
		block-size: 2rem;
		translate: -50% -50%;
		outline: none;
	}

	.stage :global(.crop-handle::before) {
		content: '';
		inline-size: 0.75rem;
		block-size: 0.75rem;
		border: 1px solid rgb(0 0 0 / 0.4);
		border-radius: 50%;
		background: white;
	}

	.stage :global(.crop-handle:focus-visible::before) {
		outline: 2px solid black;
		box-shadow: 0 0 0 4px white;
	}

	.stage :global(.crop-handle:is(.crop-handle--n, .crop-handle--s)::before) { inline-size: 1.25rem; block-size: 0.375rem; border-radius: 1rem; }
	.stage :global(.crop-handle:is(.crop-handle--e, .crop-handle--w)::before) { inline-size: 0.375rem; block-size: 1.25rem; border-radius: 1rem; }

	.stage :global(:is(.crop-handle--n, .crop-handle--ne, .crop-handle--nw)) { top: 0; }
	.stage :global(:is(.crop-handle--e, .crop-handle--w)) { top: 50%; }
	.stage :global(:is(.crop-handle--s, .crop-handle--se, .crop-handle--sw)) { top: 100%; }
	.stage :global(:is(.crop-handle--w, .crop-handle--nw, .crop-handle--sw)) { left: 0; }
	.stage :global(:is(.crop-handle--n, .crop-handle--s)) { left: 50%; }
	.stage :global(:is(.crop-handle--e, .crop-handle--ne, .crop-handle--se)) { left: 100%; }

	.crop-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-top: var(--space-3);
	}

	.crop-answers {
		display: flex;
		gap: var(--space-2);
		margin-left: auto;
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.crop-dialog-backdrop),
		:global(.crop-dialog) {
			transition: none;
		}
	}
</style>
