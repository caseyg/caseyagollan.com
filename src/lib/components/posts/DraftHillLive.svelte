<script lang="ts">
	import { onMount } from 'svelte';
	import { DraftHillSession } from '$lib/draft-hill-client.svelte';
	import DraftHill from './DraftHill.svelte';

	interface Props {
		/** `owner`: only for the signed-in owner (the composer and editor). `everyone`: visitors see dots. */
		audience?: 'everyone' | 'owner';
		currentKey?: string;
		compact?: boolean;
		/** Under a "Drafts" heading that folds the chart away; this browser remembers which way it was left. */
		collapsible?: boolean;
		listOpen?: boolean;
		/** List the drafts from GitHub again, as just after saving one. */
		fresh?: boolean;
		/** Sample drafts kept on the page, for Storybook. */
		demo?: boolean;
		/** Only the drafts on this tag's outline: one series' hill. */
		tag?: string;
	}

	let { audience = 'everyone', currentKey, compact = false, collapsible = false, listOpen = false, fresh = false, demo = false, tag }: Props = $props();

	const session = new DraftHillSession();
	const OPEN_KEY = 'draft-hill-open';
	let open = $state(false);
	// The page is drawn folded; a browser that left the chart open sees its room at once (`firstPaint`), then the chart.
	let mounted = $state(false);
	onMount(() => {
		mounted = true;
		try { open = localStorage.getItem(OPEN_KEY) === '1'; } catch { /* Folded, as it starts. */ }
		void session.load(fresh, demo, tag);
	});
	function remember(next: boolean) {
		open = next;
		try { localStorage.setItem(OPEN_KEY, next ? '1' : '0'); } catch { /* Not remembered, still usable. */ }
	}

	const owner = $derived(session.mode !== 'visitor');
	// Until the answer comes the heading is drawn without dots, so the page under it does not jump when they arrive.
	const show = $derived(!session.loaded || owner || (audience === 'everyone' && session.dots.length > 0));
</script>

<!-- The hill chart wired to the site: loads who is looking and the drafts, and saves the owner's changes. -->
{#if show}
	<DraftHill items={session.items} dots={session.dots} {owner} {currentKey} {compact} {collapsible} reserve={collapsible && !mounted} pending={!session.loaded} bind:open={() => open, remember} {listOpen} notice={session.notice} onaction={(action) => session.act(action)} />
{/if}
