<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import { PostIndex, PostsLayout, PostsSwitch } from '$lib/components/posts';
	import { POSTS_CRUMB } from '$lib/components/posts/trail';
	import { Button, ConfirmDialog, PageHeader } from '$lib/components/ui';
	import { mergeDrafts, type IndexItem } from '$lib/post-index';

	let { data }: { data: PageData } = $props();

	let content = $state<IndexItem[]>([]);
	$effect(() => {
		if (!data.signedIn) return;
		let current = true;
		content = [];
		void data.content.then((items) => { if (current) content = items; });
		return () => { current = false; };
	});
	let removed = $state<string[]>([]);
	const items = $derived(data.signedIn ? mergeDrafts(data.drafts, content).filter((item) => !removed.includes(item.key)) : []);
	let query = $state('');
	let kinds = $state<string[]>([]);

	let asking = $state<IndexItem>();
	let askingTitle = $state('');
	let form = $state<HTMLFormElement>();
	function ask(item: IndexItem) { asking = item; askingTitle = item.title; }
	function agree() {
		if (!asking?.draftId) return;
		// Sample drafts go from the page only.
		if (data.signedIn && data.demo) { removed = [...removed, asking.key]; asking = undefined; return; }
		form?.requestSubmit();
		return new Promise(() => {});
	}
</script>

<svelte:head>
	<title>Drafts - Casey Gollan</title>
	<meta name="robots" content="noindex,nofollow" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout>
	<PageHeader trail={[POSTS_CRUMB, { label: 'Drafts', href: '/posts/edit/', icon: '✏️', current: true }]} title="Drafts">
		{#snippet actions()}{#if data.signedIn}<PostsSwitch current="drafts" owner />{/if}{/snippet}
	</PageHeader>
	{#if !data.signedIn}
		<OwnerSignIn title="Sign in to see drafts" />
	{:else}
		<!-- Full page loads: a composer draft must open the form from the draft. -->
		<div data-sveltekit-reload>
			<PostIndex {items} label="Drafts" filters bind:query bind:kinds>
				{#snippet action(item)}
					{#if item.draftId}<Button variant="icon" size="sm" icon="close" label="Delete {item.title}" onclick={() => ask(item)} />{/if}
				{/snippet}
			</PostIndex>
		</div>
		<ConfirmDialog bind:open={() => !!asking, (open) => { if (!open) asking = undefined; }} title="Delete this draft?" confirm="Delete" onconfirm={agree}>“{askingTitle}” will be deleted.</ConfirmDialog>
		<form bind:this={form} method="POST" action="/new/note/?/discard" hidden>
			<input type="hidden" name="csrf" value={data.csrf} />
			<input type="hidden" name="id" value={asking?.draftId ?? ''} />
			<input type="hidden" name="return" value="/posts/edit/" />
		</form>
	{/if}
</PostsLayout>
