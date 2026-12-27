<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import { PostIndex, PostsLayout, PostsSwitch } from '$lib/components/posts';
	import { POSTS_CRUMB } from '$lib/components/posts/trail';
	import { CombineDrafts, DraftActions, DraftMenu } from '$lib/components/posts';
	import { Notice, PageHeader } from '$lib/components/ui';
	import { combineInSeries, mergeDrafts, type DraftSeries, type IndexItem } from '$lib/post-index';
	import { watchDrafts } from '$lib/drafts-events';
	import { invalidateAll } from '$app/navigation';

	let { data }: { data: PageData } = $props();

	// The private drafts, kept in step with the drafts hub: a draft another device moves, adds,
	// retitles, retags or deletes changes here too.
	let drafts = $state<IndexItem[]>([]);
	$effect.pre(() => { drafts = data.signedIn ? [...data.drafts] : []; });
	let orderError = $state('');
	const live = $derived(data.signedIn && data.hub && !data.draftsError);
	$effect(() => {
		if (!live) return;
		const due = new Map<string, ReturnType<typeof setTimeout>>();
		const refresh = (id: string) => {
			clearTimeout(due.get(id));
			due.set(id, setTimeout(() => { due.delete(id); void reread(id); }, 300));
		};
		// Changes made while the socket was down: list everything again.
		const stop = watchDrafts({ onchange: refresh, onreconnect: () => void invalidateAll() });
		return () => { stop(); due.forEach(clearTimeout); };
	});
	async function reread(id: string) {
		const answer = await fetch(`/api/drafts/order?id=${encodeURIComponent(id)}`, { headers: { accept: 'application/json' } }).catch(() => undefined);
		if (!answer?.ok) return;
		const { item } = (await answer.json()) as { item: IndexItem | null };
		const rest = drafts.filter((one) => one.draftId?.toUpperCase() !== id);
		drafts = item ? [...rest, item] : rest;
	}
	/** Moves drafts in Casey's own order here at once, then on the hub; on failure the hub's order comes back. */
	async function place(positions: Record<string, number>) {
		drafts = drafts.map((item) => item.draftId && positions[item.draftId] !== undefined ? { ...item, position: positions[item.draftId] } : item);
		if (!data.signedIn || data.demo) return;
		orderError = '';
		const answer = await fetch('/api/drafts/order', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': data.csrf }, body: JSON.stringify({ positions }) }).catch(() => undefined);
		if (answer?.ok) return;
		orderError = ((await answer?.json().catch(() => null)) as { error?: string } | null)?.error ?? 'The drafts hub couldn’t be reached.';
		await Promise.all(Object.keys(positions).map(reread));
	}

	let combining = $state<CombineDrafts>();
	/** Two drafts are one now: it stands where the draft dropped on did. The hub's word of both changes follows. */
	function combined(item: IndexItem, into: IndexItem, from: IndexItem, kept: boolean) {
		orderError = kept ? `“${from.title}” was added but couldn’t be deleted.` : '';
		series = combineInSeries(series, { into, from, as: item, kept });
		drafts = drafts.flatMap((one) => one.key === into.key ? [{ ...item, position: one.position }] : one.key === from.key && !kept ? [] : [one]);
	}

	let content = $state<IndexItem[]>([]);
	$effect(() => {
		if (!data.signedIn) return;
		let current = true;
		content = [];
		void data.content.then((items) => { if (current) content = items; });
		return () => { current = false; };
	});
	let series = $state.raw<DraftSeries[]>([]);
	$effect.pre(() => { series = data.signedIn ? data.series : []; });
	$effect(() => {
		if (!data.signedIn) return;
		let current = true;
		void data.seriesNow.then((now) => { if (current) series = now; });
		return () => { current = false; };
	});
	let removed = $state<string[]>([]);
	const items = $derived(data.signedIn ? mergeDrafts(drafts, content).filter((item) => !removed.includes(item.key)) : []);
	let query = $state('');
	let kinds = $state<string[]>([]);
	let tags = $state<string[]>([]);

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
			{#if orderError}<Notice tone="error">{orderError}</Notice>{/if}
			<PostIndex items={shown} label="Drafts" filters tagFilter sortable {series} bind:query bind:kinds bind:tags onplace={place} oncombine={(from, into) => void combining?.ask(from, into)}>
				{#snippet action(item)}
					{#if item.draftId}<DraftMenu {item} ondelete={(one) => actions?.remove(one)} onmove={(one, kind) => actions?.move(one, kind)} />{/if}
				{/snippet}
			</PostIndex>
		</div>
		<CombineDrafts bind:this={combining} csrf={data.csrf} oncombined={combined} sample={sample ? {} : undefined} />
		<DraftActions bind:this={actions} csrf={data.csrf} back="/posts/edit/" ondelete={sample ? (item) => { removed = [...removed, item.key]; } : undefined} onmove={sample ? (item, kind) => { moved = { ...moved, [item.key]: kind }; } : undefined} />
	{/if}
</PostsLayout>
