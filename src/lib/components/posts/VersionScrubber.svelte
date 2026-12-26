<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Button, Icon, Slider, Spinner } from '$lib/components/ui';
	import { versionLabel, type PostVersion } from '$lib/post-history';

	interface Props {
		/** Oldest first. The slider's right end is the last. */
		versions: Pick<PostVersion, 'id' | 'at'>[];
		/** The version shown, by its place in `versions`. Supports bind:value. */
		index?: number;
		/** The zone a version's time is told in. */
		timeZone?: string;
		/** Set while the versions are on their way. */
		loading?: boolean;
		/** What went wrong reading them, said in place of the slider. */
		error?: string;
		/** Closes the bar; leave out for no close button. */
		onclose?: () => void;
		/** Controls after the time, such as Restore in an editor. */
		actions?: Snippet<[PostVersion | Pick<PostVersion, 'id' | 'at'>]>;
		class?: string;
	}

	let { versions, index = $bindable(Math.max(0, versions.length - 1)), timeZone, loading = false, error = '', onclose, actions, class: className = '' }: Props = $props();

	const last = $derived(Math.max(0, versions.length - 1));
	const current = $derived(versions[Math.min(index, last)]);
	const label = $derived(current ? versionLabel(current.at, timeZone) : '');
</script>

<!--
	A bar for scrubbing through a post's versions: the slider runs from the first version to the
	latest, and the time beside it says when the one shown was written. Arrow keys step one
	version, Home and End go to the first and the latest.
-->
<div class="version-scrubber {className}" role="group" aria-label="Version history">
	<Icon name="history" size={18} />
	{#if loading}
		<span class="state"><Spinner label="Reading versions" size={16} /></span>
	{:else if error}
		<span class="state error" role="alert">{error}</span>
	{:else}
		<span class="line">
			<Slider label="Version" min={0} max={last} step={1} bind:value={index} valueText={label} disabled={versions.length < 2} />
		</span>
		<span class="when">
			<time datetime={current?.at}>{label}</time>
			<span class="count">{Math.min(index, last) + 1}/{versions.length}</span>
		</span>
		{#if actions && current}{@render actions(current)}{/if}
	{/if}
	{#if onclose}<Button variant="icon" size="sm" icon="close" label="Close version history" onclick={onclose} />{/if}
</div>

<style>
	/* Drawn as the site's floating bars are, but a group rather than a toolbar, so the slider keeps its arrow keys. */
	.version-scrubber {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		box-sizing: border-box;
		width: 100%;
		min-height: var(--floating-bar-height);
		padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--bg-primary);
		box-shadow: 0 6px 24px rgb(0 0 0 / 0.18);
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}

	.line {
		flex: 1 1 8rem;
		min-width: 0;
	}

	.when {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		color: var(--text-primary);
		font-variant-numeric: tabular-nums;
		line-height: var(--lh-tight);
		white-space: nowrap;
	}

	.count {
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}

	.state {
		flex: 1;
		display: flex;
		align-items: center;
	}

	.error {
		color: var(--text-primary);
	}
</style>
