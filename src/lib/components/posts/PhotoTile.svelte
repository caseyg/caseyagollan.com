<script lang="ts">
	import { Icon, TimelensFrame } from '$lib/components/ui';
	import type { MediaItem } from '$lib/posts-types';

	interface Props {
		/** The picture; for a video, its still (leave out to show the film's first frame). */
		photo?: MediaItem;
		/** Makes the tile a video's: the film's address, or true when there is only a still. */
		video?: string | true;
		/** Names a video's Timelens files: moving a cursor or dragging a finger across the tile then goes through the film. */
		timeline?: string;
		/** The post the photo belongs to. */
		href: string;
		/** The post's date as `YYYY-MM-DD`, shown on hover and focus. */
		dateKey: string;
		/** How many photos or videos the post has; more than one shows a count. */
		count?: number;
		/** Whose it is, when it isn't Casey's; shown beside the date. */
		by?: string;
		/** Fills the box it is in, whose shape is the picture's own. */
		fill?: boolean;
		/** Told when the picture's file can't be had. */
		ongone?: () => void;
	}

	let { photo, video, timeline, href, dateKey, count = 1, by, fill = false, ongone }: Props = $props();

	/** Lazy video is new to browsers and not yet in Svelte's types; one without it reads each film's first bytes. */
	const LAZY: Record<string, string> = { loading: 'lazy' };
	const name = $derived(photo?.alt || `${video ? 'Video' : 'Photo'}${by ? ` by ${by}` : ''} from ${dateKey}`);

	/** Where the cursor or a dragged finger is across the tile, 0 to 1. */
	let at = $state<number>();
	/** Where a finger came down, until it has moved enough to be a drag. A drag up or down scrolls the page (`touch-action`), which cancels this one. */
	let down: number | undefined;
	let dragged = false;
	const SLOP = 6;

	function press(event: PointerEvent) {
		dragged = false;
		down = event.pointerType === 'touch' ? event.clientX : undefined;
	}

	function across(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (!timeline) return;
		if (event.pointerType === 'touch' && !dragged) {
			if (down === undefined || Math.abs(event.clientX - down) < SLOP) return;
			dragged = true;
		}
		const box = event.currentTarget.getBoundingClientRect();
		at = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
	}

	function leave() {
		at = down = undefined;
	}

	/** Letting go of a drag isn't a tap on the link. */
	function click(event: MouseEvent) {
		if (dragged) event.preventDefault();
		dragged = false;
	}
</script>

<!-- One photo or video in a gallery, linking to its post. The date shows on hover and focus. -->
<a class="photo-tile" class:fill class:scrubs={timeline} {href} onpointerdown={press} onpointerenter={across} onpointermove={across} onpointerleave={leave} onpointercancel={leave} onclick={click}>
	{#if photo?.url}
		<img
			src={photo.url}
			alt={name}
			width={photo.width}
			height={photo.height}
			loading="lazy"
			decoding="async"
			onerror={() => ongone?.()}
		/>
	{:else if typeof video === 'string'}
		<!-- `#t` has Safari draw a frame rather than an empty box. -->
		<video src="{video}#t=0.1" aria-label={name} width={photo?.width} height={photo?.height} preload="metadata" {...LAZY} muted playsinline tabindex="-1"></video>
	{/if}
	{#if timeline && at !== undefined}<TimelensFrame id={timeline} {at} />{/if}
	{#if video}<span class="play"><Icon name="play" /></span>{/if}
	{#if count > 1}
		<span class="count" aria-label="{count} {video ? 'videos' : 'photos'}">{count}</span>
	{/if}
	<span class="date">{dateKey}{#if by}&ensp;{by}{/if}</span>
</a>

<style>
	.photo-tile {
		position: relative;
		display: block;
		overflow: hidden;
		border-radius: var(--radius-sm);
		background: var(--surface-1);
		color: var(--text-primary);
		text-decoration: none;
		transition: transform var(--duration) var(--ease-out);
	}

	.photo-tile:active {
		transform: scale(0.98);
	}

	/* A finger's sideways drag is the tile's; up and down still scrolls the page. */
	.scrubs {
		touch-action: pan-y pinch-zoom;
	}

	.photo-tile:focus-visible {
		outline: var(--focus-ring);
		outline-offset: 2px;
	}

	img,
	video {
		display: block;
		width: 100%;
		height: auto;
		/* A known size holds the tile's shape while it loads; an unknown one still gets a visible tile. */
		min-height: 4rem;
	}

	.fill,
	.fill :is(img, video) {
		height: 100%;
	}

	.fill :is(img, video) {
		min-height: 0;
		object-fit: cover;
	}

	/* A press anywhere on the tile is the link's. */
	video {
		pointer-events: none;
	}

	/* Gray labels, like the feed's other in-feed controls. */
	.count,
	.play,
	.date {
		position: absolute;
		padding: 0 var(--space-2);
		border-radius: var(--radius-full);
		background: rgb(128 128 128 / 0.85);
		font-size: var(--fs-xs);
		font-weight: var(--fw-medium);
		line-height: 1.6;
		font-variant-numeric: tabular-nums;
	}

	.count {
		top: var(--space-2);
		right: var(--space-2);
	}

	.play {
		top: var(--space-2);
		left: var(--space-2);
		display: flex;
		padding: var(--space-1);
	}

	.date {
		max-width: calc(100% - 2 * var(--space-2));
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		bottom: var(--space-2);
		left: var(--space-2);
		opacity: 0;
		transform: translateY(2px);
		transition:
			opacity var(--duration) var(--ease-out),
			transform var(--duration) var(--ease-out);
	}

	.photo-tile:focus-visible .date {
		opacity: 1;
		transform: none;
	}

	@media (hover: hover) and (pointer: fine) {
		.photo-tile:hover .date {
			opacity: 1;
			transform: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.photo-tile,
		.date {
			transition: none;
		}
	}
</style>
