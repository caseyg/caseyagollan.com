<script lang="ts">
	import { SegmentedPill, Button, Chip, ContextMenu, Popover, Spinner, TextField, type ContextMenuItem } from '$lib/components/ui';
	import { onHold } from '$lib/hold';
	import { portal } from '$lib/portal';
	import { isVideoAddress, sanitizeCaption, type Figure, type FigureAlign } from '$lib/markdown-figure';
	import { captionMarkdown } from '$lib/caption-markdown';
	import { pastedAddress } from '$lib/outline-edit';
	import { mediaSize, rememberMediaSize } from '$lib/media-sizes';

	interface Props {
		figure: Figure;
		/**
		 * `figure` is a figure block with a caption or a placement beside the text. `image` is a Markdown
		 * image: full width and no caption, until it is given either, which makes it a figure. `photo` is a photo attached to the post,
		 * whose alt text shows beneath it as it does on the post, and is edited there.
		 */
		variant?: 'figure' | 'image' | 'photo';
		/** Shows the figure's controls: placement, alt text and remove. */
		selected?: boolean;
		/** Called with the fields that changed. */
		onchange?: (changes: Partial<Figure>) => void;
		onremove?: () => void;
		/** Called when the image is clicked, to select the figure. */
		onselect?: () => void;
		/** Whether this picture is the post's main image, shown above its title and on its card. */
		main?: boolean;
		/** Called to make it the main image, or to stop it being one. Leave out where a post has none to choose. */
		onmain?: (main: boolean) => void;
		/** Called to crop the picture. Leave out where it can't be. */
		oncrop?: () => void;
		/** Called to trim the video. Leave out where it can't be. */
		ontrim?: () => void;
		/** Enter in the caption: called after it is left, to carry on writing below the picture. */
		onenter?: () => void;
		/** The picture is still on its way to the site: it shows faded under a turning ring, and has nothing to edit yet. */
		uploading?: boolean;
	}

	let { figure, variant = 'figure', selected = false, onchange, onremove, onselect, main = false, onmain: chooseMain, oncrop, ontrim, onenter, uploading = false }: Props = $props();

	// A video plays in place with its controls once it is uploaded; while it uploads it is drawn still. It is never a main image.
	const video = $derived(!!figure.video || isVideoAddress(figure.src));
	const onmain = $derived(video ? undefined : chooseMain);
	// Safari draws a video's first frame only once it is asked to start a moment in.
	const still = $derived(/#/.test(figure.src) ? figure.src : `${figure.src}#t=0.001`);
	// The room it takes, from the figure or from the last time this browser drew it, so what is under it stays put as it loads.
	const size = $derived(figure.width && figure.height ? { width: figure.width, height: figure.height } : mediaSize(figure.src));
	let loaded = $state<string>();
	function drawn(element: HTMLImageElement | HTMLVideoElement) {
		const done = () => {
			const found = element instanceof HTMLImageElement ? { width: element.naturalWidth, height: element.naturalHeight } : { width: element.videoWidth, height: element.videoHeight };
			if (!found.width) return;
			rememberMediaSize(figure.src, found);
			loaded = figure.src;
		};
		const event = element instanceof HTMLImageElement ? 'load' : 'loadedmetadata';
		if (element instanceof HTMLImageElement ? element.complete : element.readyState > 0) done();
		element.addEventListener(event, done);
		return () => element.removeEventListener(event, done);
	}
	const kindLabel = $derived(video ? 'video' : 'image');

	// A right-click, or a held finger, on the picture.
	let menu: ContextMenu | undefined = $state();
	const menuItems = $derived<ContextMenuItem[]>([{ value: 'main', label: 'Use as main image', icon: 'image', checked: main }]);
	const openMenu = (point: { x: number; y: number }) => { if (onmain) void menu?.openAt(point); };
	function contextmenu(event: MouseEvent) {
		if (!onmain) return;
		event.preventDefault();
		openMenu({ x: event.clientX, y: event.clientY });
	}
	const hold = (element: HTMLElement) => onHold(element, openMenu);

	// Alt text is written in a small panel opened from the ALT mark on the picture's corner, as in social composers.
	let editingAlt = $state(false);
	const described = $derived(!!figure.alt.trim());
	let caption: HTMLElement | undefined = $state();

	const placements: { align: FigureAlign; label: string; title: string }[] = [
		{ align: 'full', label: 'Full', title: 'Full width' },
		{ align: 'right', label: 'Right', title: 'Beside the text' },
		{ align: 'narrow', label: 'Narrow', title: 'Beside the text, narrow, for phone screenshots' }
	];
	const segments = placements.map(({ align, label, title }) => ({ label, title, value: align }));

	const photo = $derived(variant === 'photo');
	// A photo's alt text is plain text; a figure's caption is HTML.
	const read = (element: HTMLElement) => (photo ? (element.textContent ?? '').replace(/\s+/g, ' ') : sanitizeCaption(element));
	const stored = $derived(photo ? figure.alt : figure.caption);

	// The caption is edited in place. Write it only when it changed from outside,
	// so typing never resets the cursor.
	$effect(() => {
		if (!caption || read(caption).trim() === stored.trim()) return;
		if (photo) caption.textContent = stored;
		else caption.innerHTML = stored;
	});

	function captionInput() {
		if (!caption) return;
		const next = read(caption);
		if (next !== stored) onchange?.(photo ? { alt: next } : { caption: next });
	}

	/** Leaving the caption: Markdown written in it (a link, emphasis, code) becomes what it stands for. */
	function captionBlur() {
		if (!caption || photo) return;
		const written = read(caption);
		const holder = document.createElement('div');
		holder.innerHTML = captionMarkdown(written);
		const next = sanitizeCaption(holder);
		if (next !== written) onchange?.({ caption: next });
	}

	/** Alt text is one paragraph: Enter, like Escape, closes the panel. Keys stay out of the surrounding editor. */
	function altKeydown(event: KeyboardEvent) {
		event.stopPropagation();
		if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) {
			event.preventDefault();
			editingAlt = false;
		}
	}

	function captionKeydown(event: KeyboardEvent) {
		// A caption is one line; keep keys from reaching the surrounding editor.
		event.stopPropagation();
		if (event.key === 'Enter' || event.key === 'Escape') {
			event.preventDefault();
			caption?.blur();
			if (event.key === 'Enter' && !photo) onenter?.();
		}
	}

	function captionPaste(event: ClipboardEvent) {
		event.preventDefault();
		event.stopPropagation();
		// An address pasted over selected words of a caption links them.
		const address = photo ? null : pastedAddress(event.clipboardData?.getData('text/plain') ?? '');
		const words = window.getSelection()?.toString() ?? '';
		if (address && words.trim() && !pastedAddress(words)) { document.execCommand('createLink', false, address); captionInput(); return; }
		document.execCommand('insertText', false, event.clipboardData?.getData('text/plain').replace(/\s+/g, ' ') ?? '');
	}
</script>

<figure class="editable-figure {variant}" class:align-right={variant === 'figure' && figure.align !== 'full'} class:narrow={variant === 'figure' && figure.align === 'narrow'} class:selected class:uploading aria-busy={uploading || undefined}>
	{#if photo}
		<img class="photo-image" src={figure.src} alt={figure.alt} />
	{:else}
		<div class="frame">
			{#if video && !uploading}
				<!-- A video plays in place with its own controls; a press on it also selects the figure (FigureBlock). -->
				<div class="image playable" class:loading={loaded !== figure.src}>
					<!-- svelte-ignore a11y_media_has_caption: posts' videos carry no caption tracks; the figure's caption and alt text describe them. -->
					<video src={still} aria-label={figure.alt || undefined} controls playsinline preload="metadata" {...size} {@attach drawn}></video>
				</div>
			{:else}
				<button type="button" class="image" class:holdable={!!onmain} class:loading={loaded !== figure.src} aria-label={variant === 'image' ? `Select ${kindLabel}` : 'Select figure'} onclick={() => onselect?.()} oncontextmenu={contextmenu} use:hold>
					{#if video}
						<video src={still} aria-label={figure.alt || undefined} muted playsinline preload="metadata" tabindex="-1" {...size} {@attach drawn}></video>
					{:else}
						<img src={figure.src} alt={figure.alt} draggable={onmain ? false : undefined} {...size} {@attach drawn} />
					{/if}
					{#if uploading}<Spinner over label="Uploading" />{/if}
				</button>
			{/if}
			{#if selected}
				<div class="controls" role="toolbar" aria-label={variant === 'image' ? (video ? 'Video' : 'Image') : 'Figure'}>
					<SegmentedPill size="sm" label="Placement" {segments} value={figure.align} onValueChange={(align) => onchange?.({ align: align as FigureAlign })} />
					{#if onmain}<Button size="sm" variant="quiet" aria-pressed={main} onclick={() => onmain?.(!main)}>Main image</Button>{/if}
					{#if oncrop}<Button size="sm" variant="icon" icon="crop" label="Crop" onclick={() => oncrop()} />{/if}
					{#if ontrim}<Button size="sm" variant="icon" icon="scissors" label="Trim" onclick={() => ontrim()} />{/if}
					<Button size="sm" variant="icon" icon="trash" label="Remove {kindLabel}" onclick={() => onremove?.()} />
				</div>
			{/if}
			{#if !uploading}
				<div class="marks">
					<Popover label="Alt text" bind:open={editingAlt} side="bottom" align="start" triggerClass="alt-mark{described ? ' described' : ''}" panelClass="alt-panel">
						{#snippet trigger()}ALT{/snippet}
						<TextField label="Alt text" hideLabel multiline rows={3} value={figure.alt} oninput={(event: Event) => onchange?.({ alt: (event.currentTarget as HTMLTextAreaElement).value })} onkeydown={altKeydown} />
					</Popover>
					{#if main && onmain}<Chip variant="soft" class="main-mark">Main image</Chip>{/if}
				</div>
			{/if}
		</div>
		<!-- Out of the editor's text, which would otherwise style the menu and take it for its own. -->
		{#if onmain}<div {@attach portal}><ContextMenu bind:this={menu} items={menuItems} onAction={() => onmain?.(!main)} /></div>{/if}
	{/if}
	<figcaption
			bind:this={caption}
			contenteditable={photo ? 'plaintext-only' : 'true'}
			role={photo ? 'textbox' : undefined}
			aria-label={photo ? 'Alt text' : 'Caption'}
			data-placeholder={photo ? 'Add alt text' : 'Add a caption'}
			oninput={captionInput}
			onblur={captionBlur}
			onkeydown={captionKeydown}
			onpaste={captionPaste}
		></figcaption>
</figure>

<style>
	.editable-figure {
		position: relative;
		/* A column, so the whitespace around the optional parts never adds a line. */
		display: flex;
		flex-direction: column;
	}

	/*
	 * In the editor's text a picture keeps the room it has on the post, above and below, so captions,
	 * pictures in a row and the paragraphs around them don't run together. Each sits alone in its block,
	 * where the text's first- and last-child rules would otherwise take that room away.
	 */
	:global(.md-figure) > .editable-figure:not(.align-right) {
		margin: 1.5em 0;
	}

	:global(.md-figure:first-child) > .editable-figure:not(.align-right) {
		margin-top: 0;
	}

	:global(.md-figure:last-child) > .editable-figure:not(.align-right) {
		margin-bottom: 0;
	}

	/* As wide as the picture, so the marks and controls sit on its corners even when it is narrower than the text. */
	.frame {
		position: relative;
		display: flex;
		flex-direction: column;
		width: fit-content;
		max-width: 100%;
	}

	.align-right .frame,
	.frame:has(video) {
		width: auto;
	}

	/* On a phone a narrow figure stands alone at part of the width, as on the post; its marks and controls stay on it. */
	@media (max-width: 640px) {
		.editable-figure.narrow .frame {
			max-width: 60%;
		}

		.editable-figure.narrow .frame .image img {
			max-width: 100%;
		}
	}

	.image {
		position: relative;
		display: flex;
		flex-direction: column;
		width: 100%;
		/* Still selectable while the image loads or if it is missing. */
		min-height: 2.5rem;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}

	/* A held finger opens the site's menu, not the browser's own for a picture. */
	.image.holdable,
	.image.holdable img {
		-webkit-touch-callout: none;
		user-select: none;
	}

	.image img,
	.image video {
		display: block;
		max-width: 100%;
		height: auto;
		margin: 0;
	}

	/* On its way, in the room it will take. */
	.image.loading img[width] {
		background: var(--surface-2);
	}

	.image video {
		width: 100%;
		height: auto;
		border-radius: var(--radius-sm);
		background: var(--surface-sunken);
	}

	/* Only while it uploads is a video a still picture that a press selects. */
	button.image video {
		pointer-events: none;
	}

	.image.playable {
		cursor: auto;
	}

	/* Marks on the picture's bottom corner: its alt text, and whether it is the main image. */
	.marks {
		position: absolute;
		bottom: var(--space-2);
		left: var(--space-2);
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}

	/* A video's own controls run along its foot, so its marks sit on its top corner. */
	.frame:has(.playable) .marks {
		top: var(--space-2);
		bottom: auto;
	}

	.marks :global(.main-mark) {
		background: var(--bg-primary);
	}

	.marks :global(.popover-trigger.alt-mark) {
		padding: 0.125rem var(--space-2);
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--bg-primary) 85%, transparent);
		color: var(--text-muted);
		font-size: var(--fs-xs);
		font-weight: var(--fw-semibold);
		letter-spacing: 0.04em;
		box-shadow: inset 0 0 0 1px var(--border);
	}

	.marks :global(.popover-trigger.alt-mark.described) {
		background: var(--text-primary);
		color: var(--bg-primary);
		box-shadow: none;
	}

	/* Declared inside the editor's text, whose kept spaces would otherwise add blank lines to the panel. */
	:global(.popover-panel.alt-panel) {
		display: flex;
		flex-direction: column;
		white-space: normal;
		width: min(24rem, calc(100vw - 2 * var(--space-4)));
	}

	:global(.popover-panel.alt-panel :is(h2, .text-field)) {
		margin: 0;
		font-size: var(--fs-sm);
	}

	/* Attached photos sit as they do on the post, with their alt text beneath. */
	.photo-image {
		display: block;
		max-width: 100%;
		height: auto;
		border-radius: var(--radius-sm);
	}

	.photo figcaption {
		margin-top: var(--space-2);
		padding: var(--space-1) 0;
		border-bottom: 1px solid transparent;
		color: var(--text-muted);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	.photo figcaption:hover {
		border-bottom-color: var(--border);
	}

	.photo figcaption:focus {
		border-bottom-color: var(--border-strong);
		color: var(--text-primary);
	}

	.uploading .image img,
	.uploading .image video {
		opacity: 0.4;
	}

	.uploading figcaption {
		display: none;
	}

	.editable-figure.selected .image img,
	.editable-figure.selected .image video {
		outline: 2px solid var(--text-primary);
		outline-offset: 2px;
	}

	/* The picture's controls sit on its top edge, over the picture rather than the words above it. */
	.controls {
		position: absolute;
		top: var(--space-2);
		right: var(--space-2);
		z-index: var(--z-menu);
		display: flex;
		align-items: center;
		gap: var(--space-1);
		flex-wrap: wrap;
		justify-content: flex-end;
		box-sizing: border-box;
		max-width: calc(100% - 2 * var(--space-2));
		padding: var(--space-1);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg-primary);
		font-size: var(--fs-sm);
	}

	figcaption {
		min-height: 1lh;
		outline: 0;
		cursor: text;
	}

	/* A figure's caption reads as it does on the post: small, muted, a short step below the picture. */
	.editable-figure:not(.photo) figcaption {
		margin-top: var(--space-2);
		color: var(--text-muted);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	.editable-figure:not(.photo) figcaption:focus {
		color: var(--text-primary);
	}

	figcaption:empty::before {
		content: attr(data-placeholder);
		color: var(--text-muted);
		opacity: 0.7;
	}

	.editable-figure:not(.photo):not(.selected) figcaption:empty:not(:focus) {
		display: none;
	}

	.figure figcaption:focus-visible {
		box-shadow: 0 1px 0 var(--border-strong);
	}
</style>
