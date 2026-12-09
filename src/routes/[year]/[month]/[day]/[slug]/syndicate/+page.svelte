<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import { rememberOwner } from '$lib/owner';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import ComposerToolbar from '$lib/components/composer/ComposerToolbar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import SyndicationList from '$lib/components/composer/SyndicationList.svelte';
	import { Notice, Page, PageHeader, CheckboxGroup, ToggleChip } from '$lib/components/ui';
	import SocialCopies from '$lib/components/composer/SocialCopies.svelte';
	import { copyMeasure, type CopyWarnings } from '$lib/social-copies';
	import { altLength, PHOTO_LIMITS, type SocialService } from '$lib/social-text';
	import { chosenPhotos, startPhotos } from '$lib/thread-photos';
	import { swapMentions } from '$lib/mention-swap';
	import { mediaUpload } from '$lib/inline-image';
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
	// One text for both while the copies differ only in their handles; side by side once they differ more.
	let linked = $state(untrack(() => {
		if (form && 'linked' in form) return form.linked ?? false;
		const copies = Object.entries(initial).map(([, posts]) => (posts.length ? posts : ['']).map(text => data.signedIn ? swapMentions(text, 'bluesky', data.mentions) : text));
		return copies.length < 2 || copies.every(copy => JSON.stringify(copy) === JSON.stringify(copies[0]));
	}));
	// Each network's thread, one entry per post. Linked, both start from Bluesky's, the shorter limit.
	let threads = $state<Record<string, string[]>>(untrack(() => {
		// A mention written once in the post goes out under each network's own handle for that person.
		const handles = (service: string, text: string) => form || !data.signedIn ? text : swapMentions(text, service as SocialService, data.mentions);
		const own = Object.fromEntries(Object.entries(initial).map(([service, posts]) => [service, posts.length ? posts.map(text => handles(service, text)) : ['']]));
		const first = own.bluesky ?? own.mastodon ?? [''];
		return linked ? { ...own, bluesky: [...first], mastodon: [...first] } : own;
	}));
	const chosen = $derived(ready.filter(d => targets.includes(d.service)));
	// Mastodon's content warning on each post, as the post has them or as they were last sent from here; empty for none.
	let warnings = $state<CopyWarnings>(untrack(() => Object.fromEntries(ready.filter(d => d.warnings).map(d => [d.service, form && Array.isArray(form.warning) ? form.warning : d.warnings!]))));
	const warningDefaults = $derived(Object.fromEntries(ready.filter(d => d.warning).map(d => [d.service, d.warning!])));
	// One shared thread while linked: the first chosen network's, sent to every chosen network.
	const shared = $derived(linked && chosen.length > 1);
	const editors = $derived(shared ? [chosen[0]] : chosen);
	const fitsFor = (service: SocialService) => copyMeasure(shared ? chosen : chosen.filter(d => d.service === service), warnings).fits;
	const thread = (service: SocialService) => threads[service] ?? [''];
	const fullText = $derived(data.signedIn ? data.source : { text: '', link: '', stored: false });
	// Saving keeps the thread on the post, where Micropub clients read and edit it too.
	const canSave = $derived(fullText.stored || editors.some(d => thread(d.service).length > 1));
	const over = $derived(editors.some(d => thread(d.service).some((text, index) => !text.trim() || !fitsFor(d.service)(text, index))));

	// The post's photos, each on a post of each network's thread; after a failed send, where they were then.
	// Pictures uploaded here before a failed send come back too.
	let photos = $state(untrack(() => {
		const own = data.signedIn ? data.photos : [];
		const restore = (photo: { url: string; alt: string; post?: number; on?: Partial<Record<SocialService, number>> }) => {
			const sent = form?.photos?.find(item => item.url === photo.url);
			return { url: photo.url, alt: sent?.alt ?? photo.alt, on: sent ? sent.on ?? { bluesky: sent.post ?? 0, mastodon: sent.post ?? 0 } : {} };
		};
		if (!form?.photos) return startPhotos(own);
		return startPhotos([...own.map(restore), ...form.photos.filter(item => !own.some(photo => photo.url === item.url)).map(restore)]);
	}));
	// Pictures from the device go to the site's media host, then onto the post they were added to.
	const upload = $derived(data.signedIn ? mediaUpload(data.csrf) : undefined);
	let uploadError = $state('');
	// Alt text fits every network it goes to.
	const altLimit = $derived(Math.min(...(chosen.length ? chosen : ready).map(d => PHOTO_LIMITS[d.service].alt)));
	const going = $derived(chosenPhotos(photos, chosen.map(d => d.service), Object.fromEntries(chosen.map(d => [d.service, thread(shared ? chosen[0].service : d.service).length]))));
	const photoField = $derived(JSON.stringify(going));
	const altOver = $derived(going.some(photo => altLength(photo.alt.trim()) > altLimit));

	// Adding to copies already sent: new posts go out as replies to the last post on each network.
	const extendable = $derived(destinations.filter(d => d.available && d.links.length && (!d.pending || d.continuing)));
	// A failed try, or an addition that stopped partway, shows its posts again.
	const unsent: Partial<Record<string, string[]>> = untrack(() => (form && 'more' in form ? form.more : undefined) ?? Object.fromEntries(destinations.filter(d => d.continuing).map(d => [d.service, d.continuing!])));
	let adding = $state(Object.values(unsent).some(posts => posts?.some(text => text.trim())));
	let more = $state<Record<string, string[]>>({ bluesky: unsent.bluesky?.length ? [...unsent.bluesky] : [''], mastodon: unsent.mastodon?.length ? [...unsent.mastodon] : [''] });
	let moreLinked = $state(JSON.stringify(unsent.bluesky ?? unsent.mastodon ?? []) === JSON.stringify(unsent.mastodon ?? unsent.bluesky ?? []));
	const moreOver = $derived.by(() => {
		const written = (moreLinked ? extendable.slice(0, 1) : extendable).map(d => ({ d, posts: (more[d.service] ?? []).filter(text => text.trim()) }));
		return !written.some(({ posts }) => posts.length) || written.some(({ d, posts }) => posts.some(text => !copyMeasure(moreLinked ? extendable : [d]).fits(text)));
	});

	let sending = $state(false);
	// The button pressed. Buttons turn disabled while the form goes, and a browser leaves a disabled button's value out, so it is sent in a field of its own.
	let intent = $state('');
	onMount(() => { if (data.signedIn) rememberOwner(true); });
</script>

<svelte:head><title>Syndicate {kind} — Casey Gollan</title><meta name="robots" content="noindex,nofollow" /></svelte:head>

<Page as="main" class="compose-page {(adding ? (moreLinked ? 1 : extendable.length) : editors.length) > 1 ? 'compose-wide' : ''}">
	{#if !data.signedIn}
		<PageHeader trail={[{ label: 'Posts', href: '/posts/', icon: '📡' }, { label: 'Original post', href: postHref }]} />
		<OwnerSignIn title="Sign in to syndicate this post" />
	{:else}
		<ComposerBar close={{ href: postHref, label: 'Back to the post' }} title="Syndicate {kind}" icon="share">
			{#snippet tools()}<Button variant="icon" icon="article" label="Edit {kind}" href="{postHref}edit/" />{/snippet}
			{#snippet actions()}
				{#if adding}
					<Button variant="primary" type="submit" form="syndicate" name="intent" value="extend" disabled={sending || moreOver}>{sending && intent === 'extend' ? 'Posting…' : 'Post'}</Button>
				{:else if ready.length && canSave}<Button type="submit" form="syndicate" name="intent" value="save" disabled={sending || over}>{sending && intent === 'save' ? 'Saving…' : 'Save thread'}</Button>{/if}
				{#if ready.length && !adding}
					<Button variant="primary" type="submit" form="syndicate" name="intent" value="send" disabled={sending || !chosen.length || over || altOver}>{sending && intent === 'send' ? 'Posting…' : 'Post'}</Button>
				{/if}
			{/snippet}
		</ComposerBar>
		{#if form?.message}<Notice>{form.message}</Notice>{/if}
		{#if uploadError}<Notice>{uploadError}</Notice>{/if}
		<form id="syndicate" class="composer" method="POST" onsubmit={(event) => { intent = (event.submitter as HTMLButtonElement | null)?.value || 'send'; sending = true; }}>
			<input type="hidden" name="intent" value={intent} />
			<input type="hidden" name="csrf" value={data.csrf} />
			<input type="hidden" name="revision" value={data.revision} />
			{#if linked}<input type="hidden" name="linked" value="on" />{/if}
			<a class="title" href={postHref}>{data.title || data.postUrl}</a>

			{#if settled.length}
				<SyndicationList destinations={settled}>
					{#if unrecorded}
						<Button variant="quiet" type="submit" name="intent" value="sync" disabled={sending}>Save links to the post</Button>
					{/if}
					{#if extendable.length && !adding}<Button variant="quiet" icon="plus" onclick={() => { adding = true; }}>Add to thread</Button>{/if}
				</SyndicationList>
			{/if}

			{#if adding}
				<SocialCopies networks={extendable} bind:threads={more} bind:linked={moreLinked} names={service => `more-${service}`} id="more" mentions={data.mentions} framed onremove={() => { adding = false; }} />
			{:else if ready.length}
				<SocialCopies networks={chosen} bind:threads bind:linked bind:photos {upload} onuploaderror={(message) => { uploadError = message; }} {altLimit} bind:warnings {warningDefaults} source={fullText} mentions={data.mentions} />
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
	{/if}
</Page>

<style>
	:global(.compose-page) { max-width: 40rem; }
	/* Two copies side by side need the width of two. */
	:global(.compose-page.compose-wide) { max-width: 68rem; }
	.composer { display: flex; flex-direction: column; gap: var(--space-3); }
	.title { color: var(--text-primary); font-size: var(--fs-2xl); font-weight: var(--fw-semibold); line-height: var(--lh-tight); letter-spacing: var(--tracking-tight); text-decoration: none; overflow-wrap: anywhere; }
	@media (hover: hover) { .title:hover { text-decoration: underline; text-decoration-thickness: from-font; text-underline-offset: var(--underline-offset); } }
</style>
