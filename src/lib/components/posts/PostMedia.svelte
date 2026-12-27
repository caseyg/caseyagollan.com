<script lang="ts">
	import type { MediaItem } from '$lib/posts-types';
	import type { ImageSize } from '$lib/image-size';
	import { timelines } from '$lib/components/ui/timelines';

	interface Props {
		photos?: MediaItem[];
		videos?: MediaItem[];
		/** Audio files play inline; `alt` names the recording. */
		audio?: MediaItem[];
		/** An article's pictures above its title: featured, with no caption under them. */
		lead?: boolean;
		/** Small and with no captions, each picture whole and never cropped: an article's lead as a card in a feed shows it (one, at its own shape), or a note's pictures in a row in a short list. */
		thumb?: boolean;
		/** An article's lead across the top of its card, for a wide picture: the card's whole width at most, and never taller than a few lines of its words. */
		banner?: boolean;
		/** Told a picture's size once the browser has it, for pictures that came without one. */
		onsize?: (size: ImageSize, item: MediaItem) => void;
	}

	let { photos, videos, audio, lead = false, thumb = false, banner = false, onsize }: Props = $props();

	// A picture may have arrived before the page woke up, so it is asked as well as listened to.
	function measured(img: HTMLImageElement, item: MediaItem) {
		const tell = () => { if (img.naturalWidth && img.naturalHeight) onsize?.({ width: img.naturalWidth, height: img.naturalHeight }, item); };
		if (img.complete) tell();
		img.addEventListener('load', tell);
		return { destroy: () => img.removeEventListener('load', tell) };
	}
</script>

{#if photos && photos.length > 0}
	<div class="media" class:lead class:thumb class:banner>
		{#each photos as img (img.url)}
			<figure>
				<img src={img.url} alt={img.alt ?? 'Photo'} class={lead ? 'u-featured' : 'u-photo'} loading={lead ? 'eager' : 'lazy'} width={img.width} height={img.height} class:sized={!!(img.width && img.height)} style:--natural={img.width ? `${img.width}px` : undefined} style:--ratio={img.width && img.height ? img.width / img.height : undefined} use:measured={img} />
				{#if img.alt && !lead && !thumb}
					<figcaption>{img.alt}</figcaption>
				{/if}
			</figure>
		{/each}
	</div>
{/if}

{#if videos && videos.length > 0}
	<div class="media" {@attach timelines}>
		{#each videos as vid (vid.url)}
			<figure>
				<div class="film">
					<!-- svelte-ignore a11y_media_has_caption -->
					<video controls class="u-video" preload="metadata" width={vid.width} height={vid.height}>
						<source src={vid.url} type={vid.type} />
					</video>
					{#if vid.timeline}<span class="timelens-room" data-timelens={vid.timeline}></span>{/if}
				</div>
				{#if vid.alt}
					<figcaption>{vid.alt}</figcaption>
				{/if}
			</figure>
		{/each}
	</div>
{/if}

{#if audio && audio.length > 0}
	<div class="media">
		{#each audio as clip (clip.url)}
			<figure>
				<audio controls class="u-audio" preload="metadata">
					<source src={clip.url} type={clip.type} />
					<a href={clip.url}>Download the audio</a>
				</audio>
				{#if clip.alt}
					<figcaption>{clip.alt}</figcaption>
				{/if}
			</figure>
		{/each}
	</div>
{/if}

<style>
	.media {
		margin: var(--space-2) 0;
	}

	figure {
		margin: 0 0 var(--space-4);
	}

	figure:last-child {
		margin-bottom: 0;
	}

	.lead {
		margin: 0 0 var(--space-4);
	}

	.thumb,
	.thumb figure {
		margin: 0;
	}

	/* The whole picture at its own shape, never cropped. */
	.thumb img {
		width: 100%;
		height: auto;
	}

	.banner,
	.banner figure {
		margin: 0;
	}

	/* Whole and at its own shape: as wide as the card allows, short of its own width and of a third of the window's height. */
	.banner img {
		width: auto;
		max-height: min(20rem, 40vh);
		object-fit: contain;
		object-position: left;
	}

	/* A picture of a known size takes that room before it arrives; without a file yet, `auto` would be nothing. */
	.banner img.sized {
		width: min(100%, var(--natural), min(20rem, 40vh) * var(--ratio));
	}

	.u-photo,
	.u-featured,
	.u-video {
		display: block;
		max-width: 100%;
		height: auto;
		border-radius: var(--radius-sm);
	}

	/* As wide as its video, so the timeline under it is too. */
	.film {
		width: fit-content;
		max-width: 100%;
	}

	/* A note's pictures: a row of small boxes, each picture whole inside its own. */
	.thumb:not(.lead) {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: var(--space-2) 0;
	}

	.thumb:not(.lead) img {
		width: 5rem;
		height: 5rem;
		object-fit: contain;
	}

	figcaption {
		margin-top: var(--space-2);
		color: var(--text-muted);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
		text-wrap: pretty;
	}
</style>
