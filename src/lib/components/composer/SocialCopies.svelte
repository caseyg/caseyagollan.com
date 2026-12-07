<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from '../ui/Button.svelte';
	import TextField from '../ui/TextField.svelte';
	import ThreadComposer from './ThreadComposer.svelte';
	import ThreadPhotos from './ThreadPhotos.svelte';
	import PhotoPicker from './PhotoPicker.svelte';
	import { swapMentions, type MentionPair } from '$lib/mention-swap';
	import { PHOTO_DRAG_TYPE, canPlace, photosOn, placePhoto, postOf, removePhoto, sharePlacement, type ThreadPhoto } from '$lib/thread-photos';
	import { copyMeasure, withWarnings, type CopyNetwork } from '$lib/social-copies';
	import { mentionQuery, type FollowedAccount, type SocialService } from '$lib/social-text';
	import { maxThreadPosts, splitIntoThread } from '$lib/social-thread';
	import follows from '$lib/data/social-follows.json';

	interface Props {
		/** The networks the copies go to. With none, nothing is drawn. */
		networks: CopyNetwork[];
		/** Each network's thread, one entry per post. */
		threads: Partial<Record<SocialService, string[]>>;
		/** One text for every network. Off, each network has its own. */
		linked: boolean;
		/** A network's form field; it repeats once per post. */
		names?: (service: SocialService) => string;
		/**
		 * The field a shared text is sent in. Without it, a shared text is sent once under
		 * every network's own field.
		 */
		sharedName?: string;
		/** Prefix of each textarea's id: `${id}-${service}-0`, … */
		id?: string;
		/** The post's whole text and its address, for threading it. */
		source?: { text: string; link?: string };
		/** Accounts offered while a mention is typed. */
		accounts?: FollowedAccount[];
		/** The same person's handle on each network: when one text becomes one each, each copy's mentions turn into its network's. */
		mentions?: MentionPair[];
		/**
		 * The post's photos and the post of each network's thread they are on. Given, every post shows
		 * its photos and an image button to choose them, and a photo can be dragged to any post of any thread.
		 */
		photos?: ThreadPhoto[];
		/** The longest alt text allowed. */
		altLimit?: number;
		/**
		 * The content warning each network's posts go out under, empty for none. A network named here
		 * shows a button that opens its warning above its text; closing it sends none.
		 */
		warnings?: Partial<Record<SocialService, string>>;
		/** A network's content warning field. */
		warningName?: (service: SocialService) => string;
		/** Other things attached to one post of a network's thread. */
		attachments?: Snippet<[number, SocialService]>;
		/** Draws a frame around the copies, to set them apart from the post being written above. */
		framed?: boolean;
		/** Shows a button that takes the copies away, back to the post's own text. */
		onremove?: () => void;
	}

	let { networks, threads = $bindable(), linked = $bindable(), names = service => service, sharedName, id = 'draft', source, accounts = follows.accounts as FollowedAccount[], mentions = [], photos = $bindable(), altLimit, warnings = $bindable(), warningName = service => `warning-${service}`, attachments: attached, framed = false, onremove }: Props = $props();

	// One shared thread while linked: the first network's, sent to every network.
	const shared = $derived(linked && networks.length > 1);
	const editors = $derived(shared ? [networks[0]] : networks);
	const reach = (service: SocialService) => shared ? networks : networks.filter(network => network.service === service);
	// A content warning counts toward the characters of the posts it goes over.
	const measure = (service: SocialService) => copyMeasure(withWarnings(reach(service), warnings));
	// Networks with a warning field, and whether each one's is open; a warning the post already has starts open.
	const warnable = (service: SocialService) => reach(service).filter(network => warnings?.[network.service] !== undefined);
	let open = $state<Partial<Record<SocialService, boolean>>>(Object.fromEntries(Object.entries(warnings ?? {}).map(([service, text]) => [service, !!text])));
	// Closed, a network's posts go out with no warning.
	function toggleWarning(service: SocialService) {
		open[service] = !open[service];
		if (open[service]) setTimeout(() => document.getElementById(`${id}-warning-${service}`)?.focus());
		else warnings = { ...warnings, [service]: '' };
	}
	const thread = (service: SocialService) => threads[service] ?? [''];
	const fieldName = (service: SocialService) => sharedName && (shared || (linked && networks.length === 1)) ? sharedName : names(service);

	function toggleLinked() {
		// Both ways, every network starts from the thread that was showing; apart, each with its own handles.
		const showing = [...thread(networks[0].service)];
		linked = !linked;
		for (const network of networks) threads[network.service] = linked ? [...showing] : showing.map(text => swapMentions(text, network.service, mentions));
	}

	// Photos: a shared thread carries one placement, so the other networks take the first one's.
	const services = (service: SocialService) => reach(service).map(network => network.service);
	const counts = $derived(Object.fromEntries(networks.map(network => [network.service, thread(shared ? networks[0].service : network.service).length])));
	$effect(() => {
		if (!shared || !photos) return;
		const first = networks[0].service, others = networks.slice(1).map(network => network.service);
		if (photos.some(photo => others.some(service => photo.on[service] !== photo.on[first]))) photos = sharePlacement(photos, first, others);
	});
	const here = (service: SocialService, index: number) => photosOn(photos ?? [], service, index, counts[service]);
	const place = (service: SocialService, index: number, url: string) => { if (photos) photos = placePhoto(photos, url, services(service), index, counts); };
	const takeOff = (service: SocialService, url: string) => { if (photos) photos = removePhoto(photos, url, services(service)); };
	const describe = (url: string, alt: string) => { if (photos) photos = photos.map(photo => photo.url === url ? { ...photo, alt } : photo); };
	const placeName = (service: SocialService, index: number) => thread(service).length > 1 ? `post ${index + 1}` : 'this post';
	const choices = (service: SocialService, index: number) => (photos ?? []).map(photo => {
		const at = postOf(photo, service, counts[service]);
		return { url: photo.url, alt: photo.alt, here: at === index, elsewhere: at !== undefined && at !== index ? at + 1 : undefined, disabled: !canPlace(photos ?? [], photo.url, services(service), index, counts) };
	});
	// The photo being dragged can't be read until it is dropped, so every post with room takes the drag.
	const hasRoom = (service: SocialService, index: number) => (photos ?? []).some(photo => postOf(photo, service, counts[service]) !== index && canPlace(photos ?? [], photo.url, services(service), index, counts));

	// Splitting: long posts break where they are; a single post can become the whole text as a thread.
	const tooLong = (service: SocialService) => thread(service).some(text => !measure(service).fits(text));
	const canThreadAll = (service: SocialService) => thread(service).length === 1 && !!source?.text && !measure(service).fits([source.text, source.link].filter(Boolean).join('\n\n'));
	function split(service: SocialService) {
		const { fits } = measure(service);
		threads[service] = tooLong(service)
			? thread(service).flatMap(text => fits(text) ? [text] : splitIntoThread(text, fits)).slice(0, maxThreadPosts)
			: splitIntoThread(source?.text ?? '', fits, source?.link);
	}

	let active = $state<{ service: SocialService; index: number } | null>(null);
	let query = $state<ReturnType<typeof mentionQuery>>(null);
	let field: HTMLTextAreaElement | null = null;
	const suggestions = $derived(query && active ? accounts.filter(account => account.service === active!.service && `${account.handle} ${account.name}`.toLowerCase().includes(query!.query)).slice(0, 8) : []);
	function track(service: SocialService, index: number, event: Event) {
		if (event instanceof KeyboardEvent && event.key === 'Escape') { query = null; return; }
		field = event.currentTarget as HTMLTextAreaElement;
		active = { service, index }; query = mentionQuery(field.value, field.selectionStart);
	}
	function insert(account: FollowedAccount) {
		if (!query || !active || !field) return;
		const end = query.start + account.handle.length + 2;
		const posts = thread(active.service), text = posts[active.index];
		posts[active.index] = text.slice(0, query.start) + '@' + account.handle + ' ' + text.slice(query.end);
		threads[active.service] = posts;
		const target = field;
		query = null;
		setTimeout(() => { target.focus(); target.setSelectionRange(end, end); });
	}
</script>

<!--
	The social copies of a post, written by hand: one text shared by every network, or one each,
	a single post or a thread. Used by /new (behind the networks' Customize button) and the
	syndicate page.
-->
{#if networks.length}
<div class="copies" class:framed>
<div class="columns" class:split={editors.length > 1}>
{#if shared && !sharedName}
	<!-- Every network submits its thread, even while one shared thread is shown. -->
	{#each networks.slice(1) as network (network.service)}
		{#each thread(networks[0].service) as text, index (index)}<input type="hidden" name={names(network.service)} value={text} />{/each}
	{/each}
{/if}
{#each editors as network, position (network.service)}
	{@const measured = measure(network.service)}
	{@const label = reach(network.service).map(item => item.name).join(' and ')}
	<div class="copy">
		{#if networks.length > 1 || onremove || warnable(network.service).length}
			<div class="head">
				<label for="{id}-{network.service}-0">{label}</label>
				{#if position === 0 || warnable(network.service).length}
					<span class="tools">
						{#each warnable(network.service) as other (other.service)}
							<Button variant="icon" size="sm" icon="eye-off" label="{other.name} content warning" pressed={!!open[other.service]} onclick={() => toggleWarning(other.service)} />
						{/each}
						{#if networks.length > 1 && position === 0}<Button variant="icon" size="sm" icon="link" label={linked ? 'One text for both. Edit each separately' : 'Use one text for both'} pressed={linked} onclick={toggleLinked} />{/if}
						{#if onremove && position === 0}<Button variant="icon" size="sm" icon="close" label="Remove the custom text" onclick={onremove} />{/if}
					</span>
				{/if}
			</div>
		{/if}
		{#each warnable(network.service) as other (other.service)}
			<input type="hidden" name={warningName(other.service)} value={warnings![other.service] ?? ''} />
			{#if open[other.service]}
				<TextField label="{other.name} content warning" hideLabel id="{id}-warning-{other.service}" placeholder="Content warning" maxlength={500}
					bind:value={() => warnings![other.service] ?? '', text => { warnings = { ...warnings, [other.service]: text }; }} />
			{/if}
		{/each}
		<ThreadComposer bind:posts={() => thread(network.service), posts => { threads[network.service] = posts; }} name={fieldName(network.service)} id="{id}-{network.service}"
			label="{label} post text" limit={measured.limit} count={measured.count} max={maxThreadPosts} counts
			onsplit={tooLong(network.service) || canThreadAll(network.service) ? () => split(network.service) : undefined}
			oninput={(index, event) => track(network.service, index, event)}
			ontrack={(index, event) => track(network.service, index, event)}
			accepts={photos?.length ? PHOTO_DRAG_TYPE : undefined} candrop={(index) => hasRoom(network.service, index)}
			ondropped={(index, url) => place(network.service, index, url)}>
			{#snippet tools(index)}
				{#if photos?.length}<PhotoPicker photos={choices(network.service, index)} place={placeName(network.service, index)} ontoggle={(url, on) => on ? takeOff(network.service, url) : place(network.service, index, url)} />{/if}
			{/snippet}
			{#snippet below(index)}
				{#if active?.service === network.service && active.index === index && query && suggestions.length}
					<div class="mentions" role="group" aria-label="Mention suggestions">
						{#each suggestions as account (account.handle)}<Button variant="quiet" size="sm" onclick={() => insert(account)}>{account.name} <span class="handle">@{account.handle}</span></Button>{/each}
					</div>
				{/if}
			{/snippet}
			{#snippet attachments(index)}
				<ThreadPhotos photos={here(network.service, index)} place={placeName(network.service, index)} {altLimit} dragType={PHOTO_DRAG_TYPE}
					onalt={describe} onremove={(url) => takeOff(network.service, url)} />
				{@render attached?.(index, network.service)}
			{/snippet}
		</ThreadComposer>
	</div>
{/each}
</div>
</div>
{/if}

<style>
	.copies { container-type: inline-size; }
	.columns { display: flex; flex-direction: column; gap: var(--space-3); }
	/* Each network's own copy stands beside the other where there is room for two. */
	@container (min-width: 44rem) {
		.columns.split { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-5); align-items: start; }
	}
	.framed { padding: var(--space-3); border: 1px solid var(--border); border-radius: var(--radius-sm); }
	.copy { display: flex; flex-direction: column; gap: var(--space-1); min-width: 0; }
	.head { display: flex; justify-content: space-between; align-items: center; gap: var(--space-2); min-height: 1.75rem; color: var(--text-muted); font-size: var(--fs-xs); letter-spacing: var(--tracking-wide); text-transform: uppercase; }
	.tools { display: flex; align-items: center; gap: var(--space-1); }
	.mentions { display: flex; flex-wrap: wrap; gap: var(--space-1); }
	.handle { color: var(--text-muted); }
</style>
