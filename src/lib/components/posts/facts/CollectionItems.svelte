<script lang="ts">
	import type { Work } from '$lib/post-facts';

	/**
	 * What a collection holds: a grid of square tiles when any item has a picture (an item without one is a
	 * tile of its words), else a numbered list. `limit` keeps a card in a feed short and links to the rest.
	 */
	interface Props {
		items: Work[];
		/** Show this many, then link to `href` for the others. */
		limit?: number;
		href?: string;
	}

	let { items, limit, href }: Props = $props();
	const pictures = $derived(items.some((item) => item.photo));
	// The link to the rest takes a tile's place, so it never stands for a single item.
	const cut = $derived(limit && href && items.length > limit ? limit : items.length);
	const shown = $derived(items.slice(0, cut));
	const rest = $derived(items.length - cut);
</script>

{#if pictures}
	<ul class="tiles">
		{#each shown as item, i (i)}
			<li class="u-children h-cite">
				<svelte:element this={item.url ? 'a' : 'span'} class="tile" class:u-url={item.url} class:words={!item.photo} href={item.url} title={item.photo ? item.name : undefined}>
					{#if item.photo}<img class="u-photo" src={item.photo} alt="" loading="lazy" decoding="async" /><span class="p-name visually-hidden">{item.name}</span>{:else}<span class="p-name">{item.name}</span>{/if}
				</svelte:element>
			</li>
		{/each}
		{#if rest}<li><a class="tile words more" {href}>{rest} more</a></li>{/if}
	</ul>
{:else}
	<ol class="list">
		{#each shown as item, i (i)}
			<li class="u-children h-cite">{#if item.url}<a class="u-url p-name" href={item.url}>{item.name}</a>{:else}<span class="p-name">{item.name}</span>{/if}{#if item.authors.length}{' '}<span class="fact-line">by {item.authors.join(', ')}</span>{/if}</li>
		{/each}
	</ol>
	{#if rest}<p><a {href}>{rest} more</a></p>{/if}
{/if}

<style>
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
		gap: var(--space-2);
		margin: var(--space-3) 0;
		padding: 0;
		list-style: none;
	}

	.tile {
		display: block;
		aspect-ratio: 1;
		overflow: hidden;
		border-radius: var(--radius-sm);
		background: var(--surface-2);
		box-shadow: inset 0 0 0 1px var(--border);
		color: inherit;
		text-decoration: none;
	}

	.tile:focus-visible {
		outline: var(--focus-ring);
		outline-offset: 2px;
	}

	.tile img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.words {
		padding: var(--space-2);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	.words .p-name {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 5;
		line-clamp: 5;
	}

	a.words:hover {
		text-decoration: underline;
	}

	.more {
		display: grid;
		place-items: center;
		color: var(--text-secondary);
	}

	.list {
		padding-left: var(--space-5);
	}

	.list li + li {
		margin-top: var(--space-1);
	}
</style>
