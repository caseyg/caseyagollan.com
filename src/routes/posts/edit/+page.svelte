<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import { PostIndex, PostsLayout, PostsSwitch } from '$lib/components/posts';
	import { POSTS_CRUMB } from '$lib/components/posts/trail';
	import { DraftActions, DraftMenu } from '$lib/components/posts';
	import { Notice, PageHeader } from '$lib/components/ui';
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

	let actions = $state<DraftActions>();
	// Sample drafts change on the page only.
	const sample = $derived(data.signedIn && data.demo);
	let moved = $state<Record<string, string>>({});
	const shown = $derived(items.map((item) => moved[item.key] ? { ...item, kind: moved[item.key]! } : item));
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
			{#if data.draftsError}<Notice tone="error">{data.draftsError}</Notice>{/if}
			<PostIndex items={shown} label="Drafts" filters sortable bind:query bind:kinds>
				{#snippet action(item)}
					{#if item.draftId}<DraftMenu {item} ondelete={(one) => actions?.remove(one)} onmove={(one, kind) => actions?.move(one, kind)} />{/if}
				{/snippet}
			</PostIndex>
		</div>
		<DraftActions bind:this={actions} csrf={data.csrf} back="/posts/edit/" ondelete={sample ? (item) => { removed = [...removed, item.key]; } : undefined} onmove={sample ? (item, kind) => { moved = { ...moved, [item.key]: kind }; } : undefined} />
	{/if}
</PostsLayout>
