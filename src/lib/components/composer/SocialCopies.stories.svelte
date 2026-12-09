<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SocialCopies from './SocialCopies.svelte';
	import { COPY_NETWORKS, SHARED_COPY_FIELD, copyField } from '$lib/social-copies';
	import type { FollowedAccount } from '$lib/social-text';
	import { SAMPLE_PHOTOS } from '$lib/storybook/sample-photos';
	import { startPhotos } from '$lib/thread-photos';

	/**
	 * The social copies of a post, written by hand. In /new it opens from Customize, beside the
	 * networks, and starts as the post's own text; on the syndicate page it is the page.
	 * Linked (the chain button), every network gets one text, measured by the tighter limit.
	 * Unlinked, each has its own text and thread, side by side where there is room, and with
	 * `mentions` each copy's mentions become that network's handles. Linked, the text is written once
	 * and each network is sent its own copy: a table under it shows each mention's handle on each
	 * network, filled from `mentions`, and any of them can be changed by hand. Type @ for mention suggestions.
	 * With `photos`, every post shows the photos on it: drag one to any post of either thread, or
	 * use a post's image button. A shared text carries one placement for both networks.
	 * With `upload`, a post also takes pictures from the device: drop one on it, paste one into
	 * it, or add one from its image button. They are the copies' alone.
	 * With `warnings`, each post of a network that has content warnings (Mastodon) gets a button that
	 * opens its own warning over its text; the warning counts toward that post's characters.
	 */
	const { Story } = defineMeta({ title: 'Composer/SocialCopies', component: SocialCopies, tags: ['!autodocs'] });
	const both = [COPY_NETWORKS.bluesky, COPY_NETWORKS.mastodon];
	const accounts: FollowedAccount[] = [
		{ service: 'bluesky', handle: 'caseyagollan.com', name: 'Casey Gollan' },
		{ service: 'mastodon', handle: 'caseyg@social.coop', name: 'Casey Gollan' }
	];
	const note = 'Question for #indieweb folks who POSSE: how do you deal with @ mentions across platforms where people have different handles?';
	const long = `${note}\n\n- post mentions across sites even if they only work on one\n- remove mentions from posts\n- adapt mentions to each site\n\nI keep going back and forth. Posting the same mention everywhere is simplest, but a handle that resolves on Bluesky is dead text on Mastodon, and the other way round. Removing them loses the point of mentioning someone. Adapting them means keeping a table of who is who on each network, which is what I have started doing.`;
</script>

<script lang="ts">
	let shared = $state({ bluesky: [note], mastodon: [note] });
	let sharedLinked = $state(true);
	let separate = $state({ bluesky: ['How do you handle @ mentions when you POSSE? cc @caseyagollan.com'], mastodon: ['How do you handle @ mentions when you POSSE? cc @caseyg@social.coop'] });
	let separateLinked = $state(false);
	let thread = $state({ bluesky: [note, '- post mentions across sites even if they only work on one\n- remove mentions from posts\n- adapt mentions to each site', 'I keep going back and forth.'], mastodon: [note] });
	let threadLinked = $state(true);
	let over = $state({ bluesky: [long], mastodon: [long] });
	let overLinked = $state(true);
	let one = $state({ mastodon: [note] });
	let oneLinked = $state(true);
	let plain = $state({ bluesky: [note], mastodon: [note] });
	let plainLinked = $state(true);
	let removed = $state(false);
	const pairs = [{ bluesky: 'caseyagollan.com', mastodon: 'caseyg@social.coop' }];
	let beside = $state({ bluesky: ['Three days in Lisbon. cc @caseyagollan.com', 'The stairwell at the hostel.', 'And the houses at dusk.'], mastodon: ['Three days in Lisbon, with more room to say so here: the harbour in the morning, the stairwell at the hostel. cc @caseyg@social.coop', 'And the houses at dusk.'] });
	let besideLinked = $state(false);
	let besidePhotos = $state(startPhotos(SAMPLE_PHOTOS.map((photo, index) => ({ ...photo, on: { bluesky: [0, 1, undefined, 2, undefined][index], mastodon: [0, 0, undefined, 1, undefined][index] } }))));
	let swap = $state({ bluesky: ['How do you handle @ mentions when you POSSE? cc @caseyagollan.com and @indieweb.bsky.social'], mastodon: ['How do you handle @ mentions when you POSSE? cc @caseyagollan.com and @indieweb.bsky.social'] });
	let swapLinked = $state(true);
	let onePhoto = $state({ bluesky: ['The harbour this morning.'], mastodon: ['The harbour this morning.'] });
	let onePhotoLinked = $state(true);
	let onePhotos = $state(startPhotos(SAMPLE_PHOTOS.slice(0, 1)));
	let more = $state({ bluesky: ['Following up: I ended up keeping a table of who is who on each network.', 'It is working well so far.'], mastodon: [''] });
	let moreLinked = $state(true);
	let warned = $state({ bluesky: ['Some AI\n\nNotes from the IndieWeb meetup, tidied up.', 'The slides are on the site.'], mastodon: ['Notes from the IndieWeb meetup, tidied up.', 'The slides are on the site.', 'Thanks to everyone who came.'] });
	let warnedLinked = $state(false);
	let warnedWarnings = $state({ mastodon: ['Some AI', '', 'Some AI'] });
	let shots = $state({ bluesky: ['What the new settings look like.', 'And where to find them.'], mastodon: ['What the new settings look like.', 'And where to find them.'] });
	let shotsLinked = $state(false);
	let shotPhotos = $state(startPhotos(SAMPLE_PHOTOS.slice(0, 1).map(photo => ({ ...photo, on: {} }))));
	// Stands in for the site's media host: the picture is read back as a data URL after a moment.
	const upload = (file: File) => new Promise<string>((resolve) => { const reader = new FileReader(); reader.onload = () => setTimeout(() => resolve(String(reader.result)), 600); reader.readAsDataURL(file); });
	let unwarned = $state({ bluesky: [note], mastodon: [note] });
	let unwarnedLinked = $state(true);
	let unwarnedWarnings = $state({ mastodon: [''] });
</script>

<Story name="One text for both">
	<form><SocialCopies networks={both} bind:threads={shared} bind:linked={sharedLinked} names={copyField} sharedName={SHARED_COPY_FIELD} {accounts} framed onremove={() => {}} /></form>
</Story>

<Story name="Each network its own">
	<form><SocialCopies networks={both} bind:threads={separate} bind:linked={separateLinked} names={copyField} sharedName={SHARED_COPY_FIELD} {accounts} framed onremove={() => {}} /></form>
</Story>

<Story name="Thread">
	<form><SocialCopies networks={both} bind:threads={thread} bind:linked={threadLinked} names={copyField} sharedName={SHARED_COPY_FIELD} {accounts} framed onremove={() => {}} /></form>
</Story>

<Story name="Too long, can split">
	<form><SocialCopies networks={both} bind:threads={over} bind:linked={overLinked} names={copyField} sharedName={SHARED_COPY_FIELD} source={{ text: long }} {accounts} framed onremove={() => {}} /></form>
</Story>

<Story name="One network">
	<form><SocialCopies networks={[COPY_NETWORKS.mastodon]} bind:threads={one} bind:linked={oneLinked} names={copyField} sharedName={SHARED_COPY_FIELD} {accounts} framed onremove={() => {}} /></form>
</Story>

<Story name="Can be removed">
	{#if removed}<button type="button" onclick={() => { removed = false; }}>Customize</button>
	{:else}<form><SocialCopies networks={both} bind:threads={plain} bind:linked={plainLinked} names={copyField} sharedName={SHARED_COPY_FIELD} {accounts} framed onremove={() => { removed = true; }} /></form>{/if}
</Story>

<Story name="On the syndicate page">
	<form><SocialCopies networks={both} bind:threads={plain} bind:linked={plainLinked} {accounts} source={{ text: long, link: 'https://caseyagollan.com/2026/12/03/mentions/' }} /></form>
</Story>

<!-- The syndicate page's Add to thread: posts that go out as replies to a copy already sent. -->
<Story name="Adding to a sent thread">
	<form><SocialCopies networks={both} bind:threads={more} bind:linked={moreLinked} names={service => `more-${service}`} id="more" {accounts} framed onremove={() => {}} /></form>
</Story>

<Story name="Phone" parameters={{ viewport: { defaultViewport: 'mobile1' } }}>
	<form><SocialCopies networks={both} bind:threads={separate} bind:linked={separateLinked} names={copyField} sharedName={SHARED_COPY_FIELD} {accounts} framed onremove={() => {}} /></form>
</Story>

<Story asChild name="Side by side with photos">
	<form class="wide"><SocialCopies networks={both} bind:threads={beside} bind:linked={besideLinked} bind:photos={besidePhotos} altLimit={1500} {accounts} mentions={pairs} /></form>
</Story>

<Story asChild name="Shared text with a photo">
	<form class="narrow"><SocialCopies networks={both} bind:threads={onePhoto} bind:linked={onePhotoLinked} bind:photos={onePhotos} altLimit={1500} {accounts} /></form>
</Story>

<Story asChild name="Mentions become each network's own">
	<form class="wide"><SocialCopies networks={both} bind:threads={swap} bind:linked={swapLinked} {accounts} mentions={pairs} /></form>
</Story>

<Story asChild name="Adding your own pictures">
	<form class="wide"><SocialCopies networks={both} bind:threads={shots} bind:linked={shotsLinked} bind:photos={shotPhotos} {upload} altLimit={1500} {accounts} /></form>
</Story>

<Story asChild name="Mastodon content warning">
	<form class="wide"><SocialCopies networks={both} bind:threads={warned} bind:linked={warnedLinked} bind:warnings={warnedWarnings} warningDefaults={{ mastodon: 'Some AI' }} {accounts} /></form>
</Story>

<Story asChild name="Shared text, no content warning yet">
	<form class="narrow"><SocialCopies networks={both} bind:threads={unwarned} bind:linked={unwarnedLinked} bind:warnings={unwarnedWarnings} warningDefaults={{ mastodon: 'Some AI' }} {accounts} /></form>
</Story>

<style>
	.narrow { width: min(40rem, 100%); }
	.wide { width: min(68rem, 100%); }
</style>
