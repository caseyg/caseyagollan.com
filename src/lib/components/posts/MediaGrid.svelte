<script module lang="ts">
	import { SvelteSet } from 'svelte/reactivity';

	/** Pictures whose file is gone, such as one an old post took from another site, get no tile. Kept for the tab, so coming back to a gallery finds everything where it was. */
	const gone = new SvelteSet<string>();
</script>

<script lang="ts">
	import { MasonryGrid } from '$lib/components/ui';
	import { galleryKey, type GalleryItem } from '$lib/media-gallery';
	import PhotoTile from './PhotoTile.svelte';

	interface Props {
		/** Pictures and videos, newest first. */
		items: GalleryItem[];
		/** Names the list for assistive technology. */
		label: string;
	}

	let { items, label }: Props = $props();

	const shown = $derived(items.filter((one) => !gone.has(galleryKey(one))));
</script>

<!-- A full-width waterfall of pictures and videos, each tile linking to the post it is in. -->
{#if shown.length}
	<MasonryGrid items={shown} key={galleryKey} {label}>
		{#snippet item(one)}
			<PhotoTile
				photo={{ url: one.src ?? '', alt: one.alt, width: one.width, height: one.height }}
				video={one.video}
				href={one.href}
				dateKey={one.date}
				count={one.count}
				by={one.by}
				ongone={() => gone.add(galleryKey(one))}
			/>
		{/snippet}
	</MasonryGrid>
{/if}
