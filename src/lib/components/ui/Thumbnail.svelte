<script lang="ts">
	interface Props {
		src: string;
		alt?: string;
		/** Opens in a new tab when given. */
		href?: string;
		/** Side of the square, as a CSS length. */
		size?: string;
	}

	let { src, alt = '', href, size = '3.5rem' }: Props = $props();
</script>

<!-- A small square crop of a picture. -->
{#if href}
	<a class="thumbnail" style:--thumb-size={size} {href} target="_blank" rel="noopener noreferrer" title={alt || undefined}>
		<img {src} {alt} loading="lazy" decoding="async" />
	</a>
{:else}
	<span class="thumbnail" style:--thumb-size={size} title={alt || undefined}><img {src} {alt} loading="lazy" decoding="async" /></span>
{/if}

<style>
	.thumbnail {
		display: block;
		width: var(--thumb-size);
		height: var(--thumb-size);
		overflow: hidden;
		border-radius: var(--radius-sm);
		background: var(--surface-2);
		box-shadow: inset 0 0 0 1px var(--border);
	}
	a.thumbnail { transition: opacity var(--duration) var(--ease); }
	a.thumbnail:hover { opacity: 0.85; }
	a.thumbnail:focus-visible { outline: var(--focus-ring); outline-offset: 2px; }
	img { display: block; width: 100%; height: 100%; object-fit: cover; }
</style>
