<script lang="ts">
	import { untrack } from 'svelte';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import SeriesEditor from '$lib/components/posts/SeriesEditor.svelte';
	import { TAGS_CRUMB } from '$lib/components/posts/trail';
	import { Button, Page, PageHeader, SegmentedPill } from '$lib/components/ui';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let editor = $state<SeriesEditor>();
	let view = $state('flat');
	let changed = $state(false);
	let saving = $state(false);
	const back = untrack(() => (data.signedIn && data.demo ? '/tags?owner=demo' : '/tags'));

	function onkeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && (event.key.toLowerCase() === 's' || event.key === 'Enter')) {
			event.preventDefault();
			void editor?.save();
		}
	}
</script>

<svelte:head><title>Edit series · Casey Gollan</title></svelte:head>
<svelte:window {onkeydown} />

<Page as="main" class="series-edit">
	{#if !data.signedIn}
		<PageHeader trail={[TAGS_CRUMB]} />
		<OwnerSignIn title="Sign in to edit series" />
	{:else}
		<ComposerBar close={{ href: back, label: 'Close' }} title="Series" icon="list-ordered">
			{#snippet tools()}
				<SegmentedPill segments={[{ label: 'Flat', value: 'flat' }, { label: 'Nested', value: 'nested' }]} size="md" tone="quiet" label="Series" value={view} onValueChange={(next) => editor?.show(next)} />
			{/snippet}
			{#snippet actions()}
				<Button variant="primary" disabled={saving || !changed} onclick={() => editor?.save()}>{saving ? 'Saving…' : changed ? 'Save' : 'Saved'}</Button>
			{/snippet}
		</ComposerBar>
		<SeriesEditor bind:this={editor} rows={data.rows} pool={data.pool} tree={data.tree} csrf={data.csrf} demo={data.demo} keep="series-kept" bind:view bind:changed bind:saving />
	{/if}
</Page>

<style>
	:global(.page.series-edit) {
		padding-top: var(--space-6);
	}
</style>
