<script lang="ts">
	import { MasonryGrid } from '$lib/components/ui';
	import type { GalleryItem } from '$lib/media-gallery';
	import PhotoTile from './PhotoTile.svelte';

	interface Props {
		/** Pictures and videos, newest first. */
		items: GalleryItem[];
		/** Names the list for assistive technology. */
		label: string;
	}

	let { items, label }: Props = $props();
</script>

<!-- A full-width waterfall of pictures and videos, each tile linking to the post it is in. -->
{#if items.length}
	<MasonryGrid {items} key={(one) => `${one.href} ${typeof one.video === 'string' ? one.video : one.src}`} {label}>
		{#snippet item(one)}
			<PhotoTile
				photo={{ url: one.src ?? '', alt: one.alt, width: one.width, height: one.height }}
				video={one.video}
				href={one.href}
				dateKey={one.date}
				count={one.count}
				by={one.by}
			/>
		{/snippet}
	</MasonryGrid>
{/if}
