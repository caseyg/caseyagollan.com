<script lang="ts">
	import { onMount } from 'svelte';
	import Notice from '../ui/Notice.svelte';
	import Switch from '../ui/Switch.svelte';

	interface Props {
		/** The draft open in the editor, as its hill chart key. */
		currentKey: string;
		/** A switch that only changes on the page, for Storybook. */
		demo?: boolean;
		/** Where the stand-in switch starts. */
		demoShown?: boolean;
		/** The draft was put on its tags' outlines or taken off them. */
		onchange?: () => void;
	}

	let { currentKey, demo = false, demoShown = false, onchange }: Props = $props();

	let shown = $state(false);
	let ready = $state(false);
	let busy = $state(false);
	let failure = $state('');
	let csrf = '';

	onMount(async () => {
		if (demo) {
			shown = demoShown;
			ready = true;
			return;
		}
		try {
			const response = await fetch(`/api/tags/outline?key=${encodeURIComponent(currentKey)}`, { credentials: 'same-origin', cache: 'no-store' });
			if (!response.ok) return;
			const answer = (await response.json()) as { csrf: string; canSave: boolean; shown: boolean };
			csrf = answer.csrf;
			shown = answer.shown;
			ready = answer.canSave;
		} catch {
			/* No switch, then. */
		}
	});

	async function set(next: boolean) {
		failure = '';
		if (demo) {
			shown = next;
			return;
		}
		busy = true;
		const before = shown;
		shown = next;
		try {
			const response = await fetch('/api/tags/outline', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify({ action: next ? 'show' : 'hide', key: currentKey }) });
			const answer = (await response.json().catch(() => ({}))) as { error?: string };
			if (!response.ok) throw new Error(answer.error ?? 'That didn’t save. Try again in a moment.');
			onchange?.();
		} catch (cause) {
			shown = before;
			failure = cause instanceof Error ? cause.message : 'That didn’t save. Try again in a moment.';
		} finally {
			busy = false;
		}
	}
</script>

<!-- Whether the draft's working title is listed on its tags' pages, in their outlines. -->
{#if ready}
	<div class="tag-pages-switch">
		<Switch disabled={busy} bind:checked={() => shown, (next) => void set(next)}>Show title on tag pages</Switch>
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
	</div>
{/if}

<style>
	.tag-pages-switch {
		display: grid;
		gap: var(--space-1);
		margin-block-start: var(--space-2);
	}

</style>
