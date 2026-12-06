<script lang="ts">
	import type { MediaItem } from '$lib/posts-types';

	interface Props {
		photos?: MediaItem[];
		videos?: MediaItem[];
		/** Audio files play inline; `alt` names the recording. */
		audio?: MediaItem[];
		/** An article's pictures above its title: featured, with no caption under them. */
		lead?: boolean;
		/** Small and with no captions, each picture whole and never cropped: an article's lead as a card in a feed shows it (one, at its own shape), or a note's pictures in a row in a short list. */
		thumb?: boolean;
	}

	let { photos, videos, audio, lead = false, thumb = false }: Props = $props();
</script>

{#if photos && photos.length > 0}
	<div class="media" class:lead class:thumb>
		{#each photos as img (img.url)}
			<figure>
				<img src={img.url} alt={img.alt ?? 'Photo'} class={lead ? 'u-featured' : 'u-photo'} loading={lead ? 'eager' : 'lazy'} />
				{#if img.alt && !lead && !thumb}
					<figcaption>{img.alt}</figcaption>
				{/if}
			</figure>
		{/each}
	</div>
{/if}

{#if videos && videos.length > 0}
	<div class="media">
		{#each videos as vid (vid.url)}
			<figure>
				<!-- svelte-ignore a11y_media_has_caption -->
				<video controls class="u-video" preload="metadata">
					<source src={vid.url} type={vid.type} />
				</video>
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

	.u-photo,
	.u-featured,
	.u-video {
		display: block;
		max-width: 100%;
		height: auto;
		border-radius: var(--radius-sm);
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
