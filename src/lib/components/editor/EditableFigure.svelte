<script lang="ts">
	import { SegmentedPill, Button, Chip, ContextMenu, Spinner, TextField, type ContextMenuItem } from '$lib/components/ui';
	import { onHold } from '$lib/hold';
	import { portal } from '$lib/portal';
	import { isVideoAddress, sanitizeCaption, type Figure, type FigureAlign } from '$lib/markdown-figure';
	import { captionMarkdown } from '$lib/caption-markdown';
	import { pastedAddress } from '$lib/outline-edit';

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
		/** The picture is still on its way to the site: it shows faded under a turning ring, and has nothing to edit yet. */
		uploading?: boolean;
	}

	let { figure, variant = 'figure', selected = false, onchange, onremove, onselect, main = false, onmain: chooseMain, uploading = false }: Props = $props();

	// A video is drawn still, at its first frame, so a click selects it rather than playing it. It is never a main image.
	const video = $derived(!!figure.video || isVideoAddress(figure.src));
	const onmain = $derived(video ? undefined : chooseMain);
	// Safari draws a video's first frame only once it is asked to start a moment in.
	const still = $derived(/#/.test(figure.src) ? figure.src : `${figure.src}#t=0.001`);
	const kindLabel = $derived(video ? 'video' : 'image');

	// The controls float above the picture. Where the editor's own edge is too close above to show them
	// (a picture at the top of a post, or scrolled to the top of the editor), they sit on the picture's top edge instead.
	let root: HTMLElement | undefined = $state();
	let controls: HTMLElement | undefined = $state();
	let inside = $state(false);
	$effect(() => {
		if (!selected || !root || !controls) return;
		const figure = root, bar = controls;
		let scroller: HTMLElement | null = figure.parentElement;
		while (scroller && !/auto|scroll|hidden|clip/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
		// The formatting bar sticks to the top of a long post, so the controls stay clear of it too.
		const formatting = figure.closest('.markdown-editor')?.querySelector('.toolbar');
		const place = () => {
			const edge = Math.max(scroller ? scroller.getBoundingClientRect().top : 0, formatting?.getBoundingClientRect().bottom ?? 0);
			inside = figure.getBoundingClientRect().top - edge < bar.offsetHeight + 8;
		};
		place();
		scroller?.addEventListener('scroll', place, { passive: true });
		window.addEventListener('scroll', place, { passive: true });
		window.addEventListener('resize', place);
		return () => { scroller?.removeEventListener('scroll', place); window.removeEventListener('scroll', place); window.removeEventListener('resize', place); };
	});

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

	let editingAlt = $state(false);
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

	function captionKeydown(event: KeyboardEvent) {
		// A caption is one line; keep keys from reaching the surrounding editor.
		event.stopPropagation();
		if (event.key === 'Enter' || event.key === 'Escape') {
			event.preventDefault();
			caption?.blur();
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

<figure bind:this={root} class="editable-figure {variant}" class:align-right={variant === 'figure' && figure.align !== 'full'} class:narrow={variant === 'figure' && figure.align === 'narrow'} class:selected class:uploading aria-busy={uploading || undefined}>
	{#if selected && !photo}
		<div bind:this={controls} class="controls" class:inside role="toolbar" aria-label={variant === 'image' ? (video ? 'Video' : 'Image') : 'Figure'}>
			{#if !photo}<SegmentedPill size="sm" label="Placement" {segments} value={figure.align} onValueChange={(align) => onchange?.({ align: align as FigureAlign })} />{/if}
			<Button size="sm" variant="quiet" aria-pressed={editingAlt} onclick={() => (editingAlt = !editingAlt)}>Alt text</Button>
			{#if onmain}<Button size="sm" variant="quiet" aria-pressed={main} onclick={() => onmain?.(!main)}>Main image</Button>{/if}
			<Button size="sm" variant="quiet" onclick={() => onremove?.()}>Remove</Button>
		</div>
	{/if}
	{#if photo}
		<img class="photo-image" src={figure.src} alt={figure.alt} />
	{:else}
		<button type="button" class="image" class:holdable={!!onmain} aria-label={variant === 'image' ? `Select ${kindLabel}` : 'Select figure'} onclick={() => onselect?.()} oncontextmenu={contextmenu} use:hold>
			{#if video}
				<video src={still} aria-label={figure.alt || undefined} muted playsinline preload="metadata" tabindex="-1"></video>
			{:else}
				<img src={figure.src} alt={figure.alt} draggable={onmain ? false : undefined} />
			{/if}
			{#if main && onmain}<Chip variant="soft" class="main-mark">Main image</Chip>{/if}
			{#if uploading}<Spinner over label="Uploading" />{/if}
		</button>
		<!-- Out of the editor's text, which would otherwise style the menu and take it for its own. -->
		{#if onmain}<div {@attach portal}><ContextMenu bind:this={menu} items={menuItems} onAction={() => onmain?.(!main)} /></div>{/if}
	{/if}
	{#if selected && editingAlt && !photo}
		<div class="alt">
			<TextField label="Alt text" multiline rows={3} value={figure.alt} oninput={(event: Event) => onchange?.({ alt: (event.currentTarget as HTMLTextAreaElement).value })} onkeydown={(event: KeyboardEvent) => event.stopPropagation()} />
		</div>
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

	.image {
		display: block;
		width: 100%;
		/* Still selectable while the image loads or if it is missing. */
		min-height: 2.5rem;
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}

	.image {
		position: relative;
	}

	/* A held finger opens the site's menu, not the browser's own for a picture. */
	.image.holdable,
	.image.holdable img {
		-webkit-touch-callout: none;
		user-select: none;
	}

	.image :global(.main-mark) {
		position: absolute;
		top: var(--space-2);
		left: var(--space-2);
		background: var(--bg-primary);
	}

	.image img,
	.image video,
	.photo-image {
		max-width: 100%;
	}

	.image video {
		display: block;
		width: 100%;
		height: auto;
		border-radius: var(--radius-sm);
		background: var(--surface-sunken);
		pointer-events: none;
	}

	/* Attached photos sit as they do on the post, with their alt text beneath. */
	.photo-image {
		display: block;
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

	.controls {
		position: absolute;
		bottom: 100%;
		right: 0;
		z-index: var(--z-menu);
		display: flex;
		align-items: center;
		gap: var(--space-1);
		flex-wrap: wrap;
		justify-content: flex-end;
		width: max-content;
		max-width: calc(100vw - 2 * var(--space-4));
		margin-bottom: var(--space-2);
		padding: var(--space-1);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg-primary);
		font-size: var(--fs-sm);
	}

	.controls.inside {
		top: var(--space-2);
		right: var(--space-2);
		bottom: auto;
		margin-bottom: 0;
		box-sizing: border-box;
		max-width: calc(100% - 2 * var(--space-2));
	}

	.alt {
		margin-top: var(--space-2);
		font-size: var(--fs-sm);
	}

	figcaption {
		min-height: 1lh;
		outline: 0;
		cursor: text;
	}

	figcaption:empty::before {
		content: attr(data-placeholder);
		color: var(--text-muted);
	}

	.editable-figure:not(.photo):not(.selected) figcaption:empty:not(:focus) {
		display: none;
	}

	.figure figcaption:focus-visible {
		box-shadow: 0 1px 0 var(--border-strong);
	}
</style>
