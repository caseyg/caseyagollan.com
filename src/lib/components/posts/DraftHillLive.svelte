<script lang="ts">
	import { onMount } from 'svelte';
	import { DraftHillSession } from '$lib/draft-hill-client.svelte';
	import DraftHill from './DraftHill.svelte';

	interface Props {
		/** `owner`: only for the signed-in owner (the composer and editor). `everyone`: visitors see dots. */
		audience?: 'everyone' | 'owner';
		currentKey?: string;
		compact?: boolean;
		listOpen?: boolean;
		/** List the drafts from GitHub again, as just after saving one. */
		fresh?: boolean;
		/** Sample drafts kept on the page, for Storybook. */
		demo?: boolean;
	}

	let { audience = 'everyone', currentKey, compact = false, listOpen = false, fresh = false, demo = false }: Props = $props();

	const session = new DraftHillSession();
	onMount(() => void session.load(fresh, demo));

	const owner = $derived(session.mode !== 'visitor');
	// Until the answer comes the hill is drawn empty, so the page under it does not jump when dots arrive.
	const show = $derived(!session.loaded || owner || (audience === 'everyone' && session.dots.length > 0));
</script>

<!-- The hill chart wired to the site: loads who is looking and the drafts, and saves the owner's changes. -->
{#if show}
	<DraftHill items={session.items} dots={session.dots} {owner} {currentKey} {compact} {listOpen} notice={session.notice} onaction={(action) => session.act(action)} />
{/if}
