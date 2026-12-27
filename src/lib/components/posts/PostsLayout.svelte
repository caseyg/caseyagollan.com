<script lang="ts">
	import type { Snippet } from 'svelte';
	import Page from '$lib/components/ui/Page.svelte';

	interface Props {
		children: Snippet;
		/** `columns` holds an index set in columns, as /tags; `full` spans the window, for a gallery such as the photos archive. */
		width?: 'reading' | 'columns' | 'full';
		/** A column beside the text on wide screens (see `Page`). */
		aside?: Snippet;
		asideLabel?: string;
		asideNarrow?: 'after' | 'hidden';
	}

	let { children, width = 'reading', aside, asideLabel, asideNarrow }: Props = $props();
</script>

<!-- The page used by every posts route: reading width, or the full window for galleries. -->
<Page {width} {aside} {asideLabel} {asideNarrow}>
	{@render children()}
</Page>
