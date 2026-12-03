<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SocialCopies from './SocialCopies.svelte';
	import { COPY_NETWORKS, SHARED_COPY_FIELD, copyField } from '$lib/social-copies';
	import type { FollowedAccount } from '$lib/social-text';

	/**
	 * The social copies of a post, written by hand. In /new it opens from Customize, beside the
	 * networks, and starts as the post's own text; on the syndicate page it is the page.
	 * Linked (the chain button), every network gets one text, measured by the tighter limit.
	 * Unlinked, each has its own text and thread. Type @ for mention suggestions.
	 */
	const { Story } = defineMeta({ title: 'Composer/SocialCopies', component: SocialCopies, tags: ['!autodocs'] });
	const both = [COPY_NETWORKS.bluesky, COPY_NETWORKS.mastodon];
	const accounts: FollowedAccount[] = [
		{ service: 'bluesky', handle: 'aaronpk.com', name: 'Aaron Parecki' },
		{ service: 'mastodon', handle: 'aaronpk@aaronparecki.com', name: 'Aaron Parecki' }
	];
	const note = 'Question for #indieweb folks who POSSE: how do you deal with @ mentions across platforms where people have different handles?';
	const long = `${note}\n\n- post mentions across sites even if they only work on one\n- remove mentions from posts\n- adapt mentions to each site\n\nI keep going back and forth. Posting the same mention everywhere is simplest, but a handle that resolves on Bluesky is dead text on Mastodon, and the other way round. Removing them loses the point of mentioning someone. Adapting them means keeping a table of who is who on each network, which is what I have started doing.`;
</script>

<script lang="ts">
	let shared = $state({ bluesky: [note], mastodon: [note] });
	let sharedLinked = $state(true);
	let separate = $state({ bluesky: ['How do you handle @ mentions when you POSSE? cc @aaronpk.com'], mastodon: ['How do you handle @ mentions when you POSSE? cc @aaronpk@aaronparecki.com'] });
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

<Story name="Phone" parameters={{ viewport: { defaultViewport: 'mobile1' } }}>
	<form><SocialCopies networks={both} bind:threads={separate} bind:linked={separateLinked} names={copyField} sharedName={SHARED_COPY_FIELD} {accounts} framed onremove={() => {}} /></form>
</Story>
