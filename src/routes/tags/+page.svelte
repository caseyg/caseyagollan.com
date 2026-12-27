<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { PostsLayout, SeriesCards, TagList, TagOutline } from '$lib/components/posts';
	import { Button, Heading, PageHeader } from '$lib/components/ui';
	import { ownerSignedIn } from '$lib/owner';
	import { outlineDrafts, ownerTagUses } from '$lib/owner-tag-uses';
	import { demoTags, keptTags } from '$lib/kept-tags';
	import { arrangeSeries } from '$lib/series-places';
	import type { TagTree, TagUse } from '$lib/tag-tree';
	import { page } from '$app/state';
	import { postsCrumb, TAGS_CRUMB } from '$lib/components/posts/trail';

	let { data }: { data: PageData } = $props();

	// The page is prerendered, so whether the owner is here is asked once it has loaded, and with it
	// the drafts kept anywhere, which the build counts only in the content repository.
	let owner = $state(false);
	let uses = $state<Record<string, TagUse> | null>(null);
	// Tags changed on /tags/edit in this browser lately, before the rebuild carries them here.
	let lately = $state<TagTree | null>(null);
	$effect(() => {
		const demo = page.url.hostname !== 'caseyagollan.com' && page.url.searchParams.get('owner') === 'demo';
		if (demo) {
			owner = true;
			lately = demoTags();
		} else {
			void ownerSignedIn().then((signedIn) => {
				owner = signedIn;
				lately = signedIn ? (keptTags()?.tree ?? null) : null;
			});
		}
		void ownerTagUses().then((answer) => (uses = answer));
	});
	const series = $derived(lately?.series ? arrangeSeries(data.series, lately.series) : data.series);
	const outline = $derived.by(() => {
		if (!uses) return data.outline;
		const drafts = outlineDrafts(data.outline, uses);
		return data.outline.map((row, index) => ({ ...row, drafts: drafts[index] }));
	});
</script>

<svelte:head>
	<title>Series and tags - Casey Gollan</title>
	<meta name="description" content="Every series and tag on posts by Casey Gollan" />
	<meta property="og:title" content="Series and tags - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

{#snippet edit()}
	{@const demo = page.url.searchParams.get('owner') === 'demo' ? '?owner=demo' : ''}
	<Button size="sm" icon="list-ordered" href="/tags/edit/series{demo}">Edit series</Button>
	<Button size="sm" icon="pencil" href="/tags/edit{demo}">Edit tags</Button>
{/snippet}

<Nav currentPage="posts" />

<PostsLayout width="columns">
	<PageHeader trail={[postsCrumb('tags'), { ...TAGS_CRUMB, current: true }]} clear>
		<div class="title">
			<Heading level={1} size="display">Series and tags</Heading>
			{#if owner}{@render edit()}{/if}
		</div>
	</PageHeader>
	<SeriesCards series={series.filter((one) => one.placing === 'shown')} more={series.filter((one) => one.placing === 'more')} />
	<!-- Where the Tags tile on /posts lands, under the series. -->
	<section id="all-tags" class="all-tags" aria-labelledby="all-tags-heading">
		<h2 id="all-tags-heading" class="visually-hidden">Tags</h2>
		<TagOutline tags={outline} />
		{#if data.tags.length}<TagList tags={data.tags} />{/if}
	</section>
</PostsLayout>

<style>
	.all-tags {
		scroll-margin-top: calc(var(--nav-lane) + var(--space-4));
	}

	.title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}
</style>
