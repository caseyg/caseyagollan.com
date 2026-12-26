<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Post } from '$lib/posts-types';
	import { Chip, Icon } from '$lib/components/ui';
	import { historyShown, type PostVersion } from '$lib/post-history';
	import VersionScrubber from './VersionScrubber.svelte';

	interface Props {
		post: Post;
		/**
		 * The post as it is drawn: given the post as the version being shown, and the button that
		 * opens the history, for the post's meta line.
		 */
		children: Snippet<[Post, Snippet | undefined]>;
		/** Versions to start from instead of asking the site, as in Storybook. */
		versions?: PostVersion[];
		/** Where to ask for the versions. */
		endpoint?: string;
		timeZone?: string;
	}

	let { post, children, versions: given, endpoint = '/api/posts/history', timeZone }: Props = $props();

	const shown = $derived(historyShown(post.type, post.properties));
	let open = $state(false);
	let versions = $state<PostVersion[] | undefined>(undefined);
	let index = $state(0);
	let loading = $state(false);
	let error = $state('');

	// The version being looked at, or the post as published when that is the latest.
	const version = $derived(open && versions && index < versions.length - 1 ? versions[index] : undefined);
	const drawn = $derived<Post>(version ? { ...post, title: version.title, summary: version.summary, content: version.content, contentFormat: version.format ?? post.contentFormat } : post);

	async function load() {
		if (versions) return;
		if (given) { versions = given; index = given.length - 1; return; }
		loading = true;
		error = '';
		try {
			const response = await fetch(`${endpoint}?path=${encodeURIComponent(post.filePath)}`);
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

	function toggle() {
		open = !open;
		if (open) void load();
	}
</script>

{#snippet button()}
	<Chip size="sm" onclick={toggle} aria-pressed={open} aria-label="Version history" title="Version history" class="history-button"><Icon name="history" size={14} /></Chip>
{/snippet}

<!--
	A post whose versions visitors may see (`version-history`; articles unless told not to) gets a
	button in its meta line. Pressed, the versions are read and a bar sticks to the bottom of the
	window while the post is in view: the slider swaps the post's title and words for the version
	under it, and the latest is the post as published.
-->
<div class="post-history">
	{@render children(drawn, shown ? button : undefined)}
	{#if open}
		<div class="bar">
			<VersionScrubber versions={versions ?? []} bind:index {timeZone} {loading} {error} onclose={() => { open = false; }} />
		</div>
	{/if}
</div>

<style>
	.bar {
		position: sticky;
		bottom: var(--space-3);
		z-index: 1;
		margin-top: var(--space-4);
	}

	:global(.history-button[aria-pressed='true']) {
		color: var(--text-primary);
	}
</style>
