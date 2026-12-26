<script lang="ts">
	import { untrack } from 'svelte';
	import { Button } from '$lib/components/ui';
	import PostContent from '$lib/components/posts/PostContent.svelte';
	import VersionScrubber from '$lib/components/posts/VersionScrubber.svelte';
	import type { PostVersion } from '$lib/post-history';

	interface Props {
		/**
		 * Where the versions are read: a composer draft by its id, or a post in the content
		 * repository by its file (on a pull request's branch when `pr` is set).
		 */
		source: { draft: string } | { path: string; pr?: number };
		/** Shows the bar while true. Supports bind:value. */
		open?: boolean;
		/** True while an earlier version is shown in place of the editor, which the page hides. */
		viewing?: boolean;
		/** Puts a version's title and words in the editor; nothing is saved until the page is. */
		onrestore: (version: PostVersion) => void;
		/** Versions to start from instead of asking the site, as in Storybook. */
		versions?: PostVersion[];
		timeZone?: string;
	}

	let { source, open = $bindable(false), viewing = $bindable(false), onrestore, versions: given, timeZone }: Props = $props();

	let versions = $state<PostVersion[] | undefined>(undefined);
	let index = $state(0);
	let loading = $state(false);
	let error = $state('');
	const shown = $derived(open && versions && index < versions.length - 1 ? versions[index] : undefined);
	$effect(() => { viewing = !!shown; });

	async function load() {
		if (given) { versions = given; index = given.length - 1; return; }
		loading = true;
		error = '';
		try {
			const address = 'draft' in source
				? `/api/drafts/history?id=${encodeURIComponent(source.draft)}`
				: `/api/posts/history?all=1&path=${encodeURIComponent(source.path)}${source.pr ? `&pr=${source.pr}` : ''}`;
			const response = await fetch(address, { cache: 'no-store' });
			if (!response.ok) throw new Error();
			const body = await response.json() as { versions?: PostVersion[] };
			versions = body.versions ?? [];
			index = Math.max(0, versions.length - 1);
		} catch {
			error = 'The versions could not be read.';
		} finally {
			loading = false;
		}
	}

	// Read again each time the bar opens, since saving makes a version.
	$effect(() => { if (open) void untrack(() => load()); });

	function restore(version: PostVersion) {
		onrestore(version);
		open = false;
	}
</script>

<!--
	The composers' version history: the same bar as a post page's (`posts/VersionScrubber`), with the
	version under the slider drawn in place of the editor and Restore to carry it back into the
	editor. The latest version is the editor itself.
-->
{#if open}
	{#if shown}
		<article class="version" aria-label="Earlier version">
			{#if shown.title}<h1 class="title">{shown.title}</h1>{/if}
			<PostContent content={shown.content} format={shown.format} />
		</article>
	{/if}
	<div class="bar">
		<VersionScrubber versions={versions ?? []} bind:index {timeZone} {loading} {error} onclose={() => { open = false; }}>
			{#snippet actions()}
				{#if shown}<Button size="sm" onclick={() => restore(shown)}>Restore</Button>{/if}
			{/snippet}
		</VersionScrubber>
	</div>
{/if}

<style>
	.version {
		min-height: 12rem;
	}

	.title {
		margin: 0 0 var(--space-3);
		font-size: var(--fs-2xl);
		font-weight: var(--fw-semibold);
		line-height: var(--lh-tight);
		letter-spacing: var(--tracking-tight);
	}

	.bar {
		position: sticky;
		bottom: var(--space-3);
		z-index: 1;
		margin: var(--space-2) 0;
	}
</style>
