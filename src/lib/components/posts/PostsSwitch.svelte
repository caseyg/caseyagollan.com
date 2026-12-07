<script lang="ts">
	import { onMount } from 'svelte';
	import SegmentedPill from '../ui/SegmentedPill.svelte';
	import { ownerSignedIn } from '$lib/owner';

	interface Props {
		/** The page being viewed. */
		current: 'drafts' | 'posts';
		/** Show it without asking whether the owner is signed in, as on the owner's own page. */
		owner?: boolean;
	}

	let { current, owner = false }: Props = $props();

	// Visitors never see it: on prerendered /posts it appears once the owner's session is confirmed.
	let shown = $state(false);
	onMount(() => {
		if (owner) return;
		const demo = location.hostname !== 'caseyagollan.com' && new URLSearchParams(location.search).get('owner') === 'demo';
		if (demo) shown = true;
		else void ownerSignedIn().then((signedIn) => (shown = signedIn));
	});
	const demoQuery = () => (typeof location !== 'undefined' && new URLSearchParams(location.search).get('owner') === 'demo' ? '?owner=demo' : '');
</script>

<!-- The owner's two lists of posts: drafts at /posts/edit/, published posts at /posts/. -->
{#if owner || shown}
	<SegmentedPill
		label="Drafts or posts"
		size="md"
		tone="quiet"
		segments={[
			{ label: 'Drafts', href: `/posts/edit/${demoQuery()}`, current: current === 'drafts' },
			{ label: 'Posts', href: `/posts/list/${demoQuery()}`, current: current === 'posts' }
		]}
	/>
{/if}
