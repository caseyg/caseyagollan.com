<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import InfiniteScroll from './InfiniteScroll.svelte';

	const { Story } = defineMeta({ title: 'Primitives/InfiniteScroll', component: InfiniteScroll, tags: ['!autodocs'] });
	const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
</script>

<script lang="ts">
	let rows = $state(20);
</script>

<!-- The list grows by twenty as its end comes near, up to a hundred. -->
<Story asChild name="Growing">
	<ol>{#each { length: rows } as _, i (i)}<li style="padding: var(--space-4)">Row {i + 1}</li>{/each}</ol>
	{#if rows < 100}<InfiniteScroll label="Loading more rows" onmore={async () => { await wait(600); rows += 20; }} />{/if}
</Story>

<!-- The next part is on its way. -->
<Story name="Loading" args={{ label: 'Loading more images', onmore: () => new Promise(() => {}) }} />
<!-- It couldn't be fetched. -->
<Story name="Failed" args={{ label: 'Loading more images', onmore: () => Promise.reject(new Error('offline')) }} />
