<script lang="ts">
	import Button from './Button.svelte';
	import Thumbnail from './Thumbnail.svelte';

	interface Props {
		/** The post's title, above its text. */
		title?: string;
		/** The post's text. Long text is cut after a few lines. */
		text?: string;
		/** A small line above the text, such as where the post lives and its place in a thread. */
		meta?: string;
		/** Where the post can be read. The whole card opens it in a new tab. */
		href?: string;
		photos?: { url: string; alt?: string }[];
		/** Shows a remove button in the corner. */
		onremove?: () => void;
		removeLabel?: string;
		/** As wide as its column and as tall as its words, instead of one of a row. */
		fill?: boolean;
	}

	let { title, text = '', meta, href, photos = [], onremove, removeLabel = 'Remove', fill = false }: Props = $props();
</script>

<!-- A tiny preview of a post: a line of where it lives, a few lines of its text, and its photos. -->
<article class="mini-post" class:linked={!!href} class:fill title={fill ? undefined : text || title || undefined}>
	{#if meta}
		<p class="meta">
			{#if href}<a href={href} target="_blank" rel="noopener noreferrer">{meta}</a>{:else}{meta}{/if}
		</p>
	{:else if href}
		<a class="cover" href={href} target="_blank" rel="noopener noreferrer" aria-label={title || text || href}></a>
	{/if}
	{#if title}<p class="title">{title}</p>{/if}
	{#if text}<p class="text" class:short={photos.length > 0}>{text}</p>{/if}
	{#if photos.length}
		<div class="photos">
			{#each photos.slice(0, 4) as photo, index (index)}<Thumbnail src={photo.url} alt={photo.alt} size="1.5rem" />{/each}
		</div>
	{/if}
	{#if onremove}
		<div class="remove"><Button variant="icon" size="sm" icon="close" label={removeLabel} onclick={onremove} /></div>
	{/if}
</article>

<style>
	.mini-post {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		box-sizing: border-box;
		width: 10rem;
		height: 6.5rem;
		padding: var(--space-2);
		overflow: hidden;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--surface-1);
		font-size: var(--fs-xs);
		line-height: var(--lh-snug);
		transition: border-color var(--duration) var(--ease);
	}
	.mini-post.linked:hover { border-color: var(--border-strong); }
	.meta { flex: none; margin: 0; padding-right: 1.25rem; overflow: hidden; color: var(--text-muted); text-overflow: ellipsis; white-space: nowrap; }
	.meta a, .meta a:hover { color: inherit; text-decoration: none; }
	/* The link covers the whole card, under the remove button. */
	.meta a::after, .cover { content: ''; position: absolute; inset: 0; border-radius: inherit; }
	.meta a:focus-visible { outline: none; }
	.meta a:focus-visible::after, .cover:focus-visible { outline: var(--focus-ring); outline-offset: -2px; }
	.text {
		flex: none;
		display: -webkit-box;
		min-height: 0;
		margin: 0;
		overflow: hidden;
		color: var(--text-secondary);
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		overflow-wrap: anywhere;
	}
	.title { flex: none; margin: 0; padding-right: 1.25rem; color: var(--text-primary); font-weight: var(--fw-medium); overflow-wrap: anywhere; }
	.fill { width: 100%; height: auto; padding: var(--space-3); font-size: var(--fs-sm); }
	.fill .text { -webkit-line-clamp: 6; line-clamp: 6; }
	.fill .remove { background: var(--bg-primary); border-radius: var(--radius-full); }
	.text.short { -webkit-line-clamp: 2; line-clamp: 2; }
	.photos { flex: none; display: flex; gap: 2px; margin-top: auto; }
	.remove { position: absolute; top: 2px; right: 2px; z-index: 1; opacity: 0; transition: opacity var(--duration) var(--ease); }
	.mini-post:hover .remove, .remove:focus-within { opacity: 1; }
	@media (hover: none) { .remove { opacity: 1; } }
</style>
