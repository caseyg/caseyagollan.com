<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { rememberOwner } from '$lib/owner';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import ComposerToolbar from '$lib/components/composer/ComposerToolbar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import SyndicationList from '$lib/components/composer/SyndicationList.svelte';
	import AttachedPhotos from '$lib/components/editor/AttachedPhotos.svelte';
	import { Heading, Notice, Page, PageHeader, CheckboxGroup, ToggleChip } from '$lib/components/ui';
	import SocialCopies from '$lib/components/composer/SocialCopies.svelte';
	import { copyMeasure } from '$lib/social-copies';
	import { altLength, PHOTO_LIMITS, type SocialService } from '$lib/social-text';
	import type { PageData, ActionData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	// Absolute, so the link works whether or not the address ends in a slash.
	const postHref = $derived(`/${page.params.year}/${page.params.month}/${page.params.day}/${encodeURIComponent(page.params.slug ?? '')}/`);

	const kind = $derived(data.signedIn ? data.kind : 'post');

	const destinations = $derived(data.signedIn ? data.destinations : []);
	// Networks this post can still be sent to; the rest only show their status.
	const ready = $derived(destinations.filter(d => d.available && !d.pending && !d.links.length));
	const unrecorded = $derived(destinations.some(d => d.unrecorded));
	// Networks still open to send to are chosen in the toolbar, so the list only shows what already happened.
	const settled = $derived(destinations.filter(d => !ready.includes(d)));

	const initial = untrack(() => form?.drafts ?? Object.fromEntries(destinations.map(d => [d.service, d.thread])));
	// Start with every open network chosen: sending is what this page is for, and Post confirms it.
	let targets = $state<string[]>(untrack(() => form?.targets ?? ready.map(d => d.service)));
	let linked = $state(untrack(() => (form && 'linked' in form ? form.linked : true) ?? true));
	// Each network's thread, one entry per post. Linked, both start from Bluesky's, the shorter limit.
	let threads = $state<Record<string, string[]>>(untrack(() => {
		const own = Object.fromEntries(Object.entries(initial).map(([service, posts]) => [service, posts.length ? [...posts] : ['']]));
		const first = own.bluesky ?? own.mastodon ?? [''];
		return linked ? { ...own, bluesky: [...first], mastodon: [...first] } : own;
	}));
	const chosen = $derived(ready.filter(d => targets.includes(d.service)));
	// One shared thread while linked: the first chosen network's, sent to every chosen network.
	const shared = $derived(linked && chosen.length > 1);
	const editors = $derived(shared ? [chosen[0]] : chosen);
	const fitsFor = (service: SocialService) => copyMeasure(shared ? chosen : chosen.filter(d => d.service === service)).fits;
	const fullText = $derived(data.signedIn ? data.source : { text: '', link: '', stored: false });
	// Saving keeps the thread on the post, where Micropub clients read and edit it too.
	const canSave = $derived(fullText.stored || (!!editors[0] && (threads[editors[0].service] ?? []).length > 1));
	const thread = (service: SocialService) => threads[service] ?? [''];
	const over = $derived(editors.some(d => thread(d.service).some(text => !text.trim() || !fitsFor(d.service)(text))));

	// The post's photos go with the copies, up to each network's limit; after a failed send, the ones chosen then.
	const maxPhotos = Math.min(PHOTO_LIMITS.bluesky.count, PHOTO_LIMITS.mastodon.count);
	let photos = $state(untrack(() => (data.signedIn ? data.photos : []).map((photo, index) => {
		const chosen = form?.photos?.find(item => item.url === photo.url);
		// Photos start on the first post of a thread; each can move to another post.
		return { ...photo, alt: chosen?.alt ?? photo.alt, included: form?.photos ? !!chosen : index < maxPhotos, post: chosen?.post ?? photo.post ?? 0 };
	})));
	// Alt text fits every network it goes to.
	const altLimit = $derived(Math.min(...(chosen.length ? chosen : ready).map(d => PHOTO_LIMITS[d.service].alt)));
	// Photos of a post past the end of the thread go on its last post.
	const postCount = $derived(editors.length ? thread(editors[0].service).length : 1);
	const postOf = (photo: { post?: number }) => Math.min(photo.post ?? 0, postCount - 1);
	const photoField = $derived(JSON.stringify(photos.filter(photo => photo.included).map(photo => ({ url: photo.url, alt: photo.alt, post: postOf(photo) }))));
	const onPost = (index: number) => photos.filter(photo => postOf(photo) === index);
	const canMove = (photo: { post?: number; included?: boolean }, step: -1 | 1) => {
		const to = postOf(photo) + step;
		return to >= 0 && to < postCount && (!photo.included || onPost(to).filter(other => other.included).length < maxPhotos);
	};
	function move(photo: { post?: number }, step: -1 | 1) { photo.post = postOf(photo) + step; }
	const altOver = $derived(photos.some(photo => photo.included && altLength(photo.alt.trim()) > altLimit));

	let sending = $state(false);
	onMount(() => { if (data.signedIn) rememberOwner(true); });
</script>

<svelte:head><title>Syndicate {kind} — Casey Gollan</title><meta name="robots" content="noindex,nofollow" /></svelte:head>

<Page as="main" class="compose-page">
	{#if !data.signedIn}
		<PageHeader trail={[{ label: 'Posts', href: '/posts/', icon: '📡' }, { label: 'Original post', href: postHref }]} tight><Heading level={1} size="display">Syndicate post</Heading></PageHeader>
		<OwnerSignIn message="Sign in to syndicate this post." />
	{:else}
		<ComposerBar close={{ href: postHref, label: 'Back to the post' }} title="Syndicate {kind}" icon="share">
			{#snippet tools()}<Button variant="icon" icon="article" label="Edit {kind}" href="{postHref}edit/" />{/snippet}
			{#snippet actions()}
				{#if ready.length && canSave}<Button type="submit" form="syndicate" name="intent" value="save" disabled={sending || over}>Save thread</Button>{/if}
				{#if ready.length}
					<Button variant="primary" type="submit" form="syndicate" name="intent" value="send" disabled={sending || !chosen.length || over || altOver}>{sending ? 'Posting…' : 'Post'}</Button>
				{/if}
			{/snippet}
		</ComposerBar>
		{#if form?.message}<Notice>{form.message}</Notice>{/if}
		<form id="syndicate" class="composer" method="POST" onsubmit={() => { sending = true; }}>
			<input type="hidden" name="csrf" value={data.csrf} />
			<input type="hidden" name="revision" value={data.revision} />
			{#if linked}<input type="hidden" name="linked" value="on" />{/if}
			<a class="title" href={postHref}>{data.title || data.postUrl}</a>

			{#if settled.length}
				<SyndicationList destinations={settled}>
					{#if unrecorded}
						<Button variant="quiet" type="submit" name="intent" value="sync" disabled={sending}>Save links to the post</Button>
					{/if}
				</SyndicationList>
			{/if}

			{#if ready.length}
				<SocialCopies networks={chosen} bind:threads bind:linked source={fullText}>
					{#snippet attachments(index)}
						<!-- Photos are shared by every network; they show under the first one's posts. -->
						{#if onPost(index).length}
							<AttachedPhotos bind:photos={() => onPost(index), () => {}} name={null} removable max={maxPhotos} {altLimit}
								onmove={postCount > 1 ? move : undefined} {canMove} />
						{/if}
					{/snippet}
				</SocialCopies>
				{#if photos.length}<input type="hidden" name="photos" value={photoField} />{/if}
				<ComposerToolbar label="Post to">
					<CheckboxGroup layout="row" label="Post to" name="targets" bind:value={targets}>
						{#each ready as destination (destination.service)}
							<ToggleChip value={destination.service} title="Post to {destination.name}">{destination.name}</ToggleChip>
						{/each}
					</CheckboxGroup>
				</ComposerToolbar>
			{/if}
		</form>
		<p class="hint footer">
			{#if ready.length}Posts share text, up to {maxPhotos} photos each and a link back. A thread goes out as replies to its first post, and every post’s link is saved on the post. Alt text edited here is saved to the post too. Mentions use each network’s handles.{/if}
			Only sends from this site and links saved on the post appear here.
		</p>
	{/if}
</Page>

<style>
	:global(.compose-page) { max-width: 40rem; }
	.composer { display: flex; flex-direction: column; gap: var(--space-3); }
	.title { color: var(--text-primary); font-size: var(--fs-2xl); font-weight: var(--fw-semibold); line-height: var(--lh-tight); letter-spacing: var(--tracking-tight); text-decoration: none; overflow-wrap: anywhere; }
	@media (hover: hover) { .title:hover { text-decoration: underline; text-decoration-thickness: from-font; text-underline-offset: var(--underline-offset); } }
	.hint { margin: var(--space-1) 0; color: var(--text-muted); font-size: var(--fs-sm); line-height: var(--lh-normal); }
	.footer { margin-top: var(--space-4); font-size: var(--fs-xs); }
</style>
