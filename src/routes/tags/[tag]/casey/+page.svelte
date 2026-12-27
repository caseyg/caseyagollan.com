<script lang="ts">
	import TagPage from '../+page.svelte';
	import type { PageData } from './$types';
	let { data }: { data: PageData } = $props();
</script>

<TagPage {data} />
