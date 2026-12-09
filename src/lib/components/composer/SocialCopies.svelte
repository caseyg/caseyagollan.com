<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import Button from '../ui/Button.svelte';
	import TextField from '../ui/TextField.svelte';
	import ThreadComposer from './ThreadComposer.svelte';
	import ThreadPhotos from './ThreadPhotos.svelte';
	import PhotoPicker from './PhotoPicker.svelte';
	import Spinner from '../ui/Spinner.svelte';
	import { uploadFailure, type Upload } from '$lib/inline-image';
	import { handleFor, mentionsIn, swapMentions, type MentionChoices, type MentionPair } from '$lib/mention-swap';
	import { PHOTO_DRAG_TYPE, canPlace, dropPost, photosOn, placePhoto, postOf, removePhoto, sharePlacement, type ThreadPhoto } from '$lib/thread-photos';
	import { copyMeasure, warningDrop, warningOf, warningSet, type CopyNetwork, type CopyWarnings } from '$lib/social-copies';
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
		/**
		 * Sends a picture from the device to the site and answers its address. Given, a post also
		 * takes pictures that aren't the post's own: dropped on it, pasted into it, or added from its
		 * image button. They go on that post and are the copies' alone.
		 */
		upload?: Upload;
		/** Called when a picture couldn't be uploaded, with what went wrong. */
		onuploaderror?: (message: string) => void;
		/** The longest alt text allowed. */
		altLimit?: number;
		/**
		 * The content warning each post of a network's thread goes out under, empty for none; a post
		 * past the end takes the last one. Every post of a network named here has a button that opens
		 * its warning over its text; closing it sends that post with none.
		 */
		warnings?: CopyWarnings;
		/** What a warning starts as when it is opened, per network: the site's own wording. */
		warningDefaults?: Partial<Record<SocialService, string>>;
		/** A network's content warning field; it repeats once per post. */
		warningName?: (service: SocialService) => string;
		/** Other things attached to one post of a network's thread. */
		attachments?: Snippet<[number, SocialService]>;
		/** Draws a frame around the copies, to set them apart from the post being written above. */
		framed?: boolean;
		/** Shows a button that takes the copies away, back to the post's own text. */
		onremove?: () => void;
	}

	let { networks, threads = $bindable(), linked = $bindable(), names = service => service, sharedName, id = 'draft', source, accounts = follows.accounts as FollowedAccount[], mentions = [], photos = $bindable(), upload, onuploaderror, altLimit, warnings = $bindable(), warningDefaults = {}, warningName = service => `warning-${service}`, attachments: attached, framed = false, onremove }: Props = $props();

	// One shared thread while linked: the first network's, sent to every network.
	const shared = $derived(linked && networks.length > 1);
	const editors = $derived(shared ? [networks[0]] : networks);
	const reach = (service: SocialService) => shared ? networks : networks.filter(network => network.service === service);
	// A content warning counts toward the characters of the post it goes over.
	const measure = (service: SocialService) => copyMeasure(reach(service), warnings);
	// Networks with warnings; a post's warning shows while it has words, or once opened empty.
	const warnable = (service: SocialService) => reach(service).filter(network => warnings?.[network.service] !== undefined);
	const warningAt = (service: SocialService, index: number) => warningOf(warnings?.[service], index);
	let opened = $state<Record<string, boolean>>({});
	const isOpen = (service: SocialService, index: number) => !!warningAt(service, index) || !!opened[`${service}-${index}`];
	const setWarning = (service: SocialService, index: number, text: string) => { warnings = { ...warnings, [service]: warningSet(warnings?.[service], counts[service], index, text) }; };
	// Pictures from the device, uploaded and put on the post they were dropped on, pasted into or added from.
	let uploading = $state<Record<string, number>>({});
	async function addFiles(service: SocialService, index: number, files: File[]) {
		if (!upload) return;
		const key = `${service}-${index}`;
		await Promise.all(files.map(async file => {
			uploading[key] = (uploading[key] ?? 0) + 1;
			try {
				const url = await upload(file);
				const added = [...(photos ?? []).filter(photo => photo.url !== url), { url, alt: '', on: {} }];
				photos = canPlace(added, url, services(service), index, counts) ? placePhoto(added, url, services(service), index, counts) : added;
			} catch (cause) { onuploaderror?.(uploadFailure(file, cause)); }
			finally { uploading[key] -= 1; }
		}));
	}
	// A post taken out of a thread takes its photos and warning with it; the later posts keep theirs.
	function removed(service: SocialService, index: number) {
		const all = services(service);
		if (photos) photos = dropPost(photos, all, index);
		if (warnings) warnings = { ...warnings, ...Object.fromEntries(all.filter(other => warnings![other]).map(other => [other, warningDrop(warnings![other], counts[other], index)])) };
		opened = Object.fromEntries(Object.entries(opened).flatMap(([key, value]) => { const [other, at] = key.split('-'); const n = Number(at); return all.includes(other as SocialService) ? n === index ? [] : [[`${other}-${n > index ? n - 1 : n}`, value]] : [[key, value]]; }));
	}
	// Closed, the post goes out with no warning; opened, it starts as the site's wording.
	function toggleWarning(service: SocialService, index: number) {
		const key = `${service}-${index}`;
		if (isOpen(service, index)) { opened[key] = false; setWarning(service, index, ''); return; }
		opened[key] = true;
		setWarning(service, index, warningDefaults[service] ?? '');
		setTimeout(() => document.getElementById(`${id}-warning-${service}-${index}`)?.focus());
	}
	const thread = (service: SocialService) => threads[service] ?? [''];
	// A shared text is written once; each network is sent its own copy of it, with that network's
	// handles, so the shown text goes under a name of its own.
	const fieldName = (service: SocialService) => sharedName && (shared || (linked && networks.length === 1)) ? sharedName : shared ? `${id}-shared` : names(service);

	// Handles chosen by hand for a mention on each network, over the people grouped on both.
	let handles = $state<MentionChoices>({});
	const copyFor = (service: SocialService, text: string) => swapMentions(text, service, mentions, handles);
	const mentioned = $derived(shared && !sharedName ? mentionsIn(thread(networks[0].service).join('\n')) : []);
	// A mention already in a network's form is that network's handle until another is chosen.
	const shownHandle = (mention: string, service: SocialService) => { const handle = handleFor(mention, service, mentions, handles) ?? ((mention.includes('@') ? 'mastodon' : 'bluesky') === service ? mention : ''); return handle ? `@${handle}` : ''; };
	function chooseHandle(mention: string, service: SocialService, handle: string) {
		handles = { ...handles, [mention]: { ...handles[mention], [service]: handle.trim().replace(/^@/, '') } };
	}
	// While shared, the other networks follow the shown text, each with its own handles.
	$effect(() => {
		if (!shared || sharedName) return;
		const text = thread(networks[0].service);
		for (const network of networks.slice(1)) {
			const copy = text.map(post => copyFor(network.service, post));
			if (JSON.stringify(copy) !== JSON.stringify(untrack(() => threads[network.service]))) threads[network.service] = copy;
		}
	});

	function toggleLinked() {
		// Both ways, every network starts from the thread that was showing; apart, each with its own handles.
		const showing = [...thread(networks[0].service)];
		linked = !linked;
		for (const network of networks) threads[network.service] = linked ? [...showing] : showing.map(text => copyFor(network.service, text));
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
	<!-- Every network submits its own copy of the one shared thread, with its own handles. -->
	{#each networks as network (network.service)}
		{#each thread(networks[0].service) as text, index (index)}<input type="hidden" name={names(network.service)} value={copyFor(network.service, text)} />{/each}
	{/each}
{/if}
{#each editors as network, position (network.service)}
	{@const measured = measure(network.service)}
	{@const label = reach(network.service).map(item => item.name).join(' and ')}
	<div class="copy">
		{#if networks.length > 1 || onremove}
			<div class="head">
				<label for="{id}-{network.service}-0">{label}</label>
				{#if position === 0}
					<span class="tools">
						{#if networks.length > 1}<Button variant="icon" size="sm" icon="link" label={linked ? 'One text for both. Edit each separately' : 'Use one text for both'} pressed={linked} onclick={toggleLinked} />{/if}
						{#if onremove}<Button variant="icon" size="sm" icon="close" label="Remove the custom text" onclick={onremove} />{/if}
					</span>
				{/if}
			</div>
		{/if}
		{#each warnable(network.service) as other (other.service)}
			{#each { length: counts[other.service] } as _, index (index)}<input type="hidden" name={warningName(other.service)} value={warningAt(other.service, index)} />{/each}
		{/each}
		<ThreadComposer bind:posts={() => thread(network.service), posts => { threads[network.service] = posts; }} name={fieldName(network.service)} id="{id}-{network.service}"
			label="{label} post text" limit={measured.limit} count={measured.count} max={maxThreadPosts} counts
			onsplit={tooLong(network.service) || canThreadAll(network.service) ? () => split(network.service) : undefined}
			oninput={(index, event) => track(network.service, index, event)}
			onremoved={(index) => removed(network.service, index)}
			onfiles={upload && photos ? (index, files) => addFiles(network.service, index, files) : undefined}
			ontrack={(index, event) => track(network.service, index, event)}
			accepts={photos?.length ? PHOTO_DRAG_TYPE : undefined} candrop={(index) => hasRoom(network.service, index)}
			ondropped={(index, url) => place(network.service, index, url)}>
			{#snippet above(index)}
				{#each warnable(network.service) as other (other.service)}
					{#if isOpen(other.service, index)}
						<TextField label="{other.name} content warning{thread(network.service).length > 1 ? `, post ${index + 1}` : ''}" hideLabel id="{id}-warning-{other.service}-{index}" placeholder="Content warning" maxlength={500}
							bind:value={() => warningAt(other.service, index), text => setWarning(other.service, index, text)} />
					{/if}
				{/each}
			{/snippet}
			{#snippet tools(index)}
				{#each warnable(network.service) as other (other.service)}
					<Button variant="icon" size="sm" icon="eye-off" label="{other.name} content warning{thread(network.service).length > 1 ? ` on post ${index + 1}` : ''}" pressed={isOpen(other.service, index)} onclick={() => toggleWarning(other.service, index)} />
				{/each}
				{#if photos?.length || (upload && photos)}<PhotoPicker photos={choices(network.service, index)} place={placeName(network.service, index)} ontoggle={(url, on) => on ? takeOff(network.service, url) : place(network.service, index, url)}
					onfiles={upload ? (files) => addFiles(network.service, index, files) : undefined} />{/if}
			{/snippet}
			{#snippet below(index)}
				{#if active?.service === network.service && active.index === index && query && suggestions.length}
					<div class="mentions" role="group" aria-label="Mention suggestions">
						{#each suggestions as account (account.handle)}<Button variant="quiet" size="sm" onclick={() => insert(account)}>{account.name} <span class="handle">@{account.handle}</span></Button>{/each}
					</div>
				{/if}
			{/snippet}
			{#snippet attachments(index)}
				{#if uploading[`${network.service}-${index}`]}<Spinner label="Uploading a picture" size={16} />{/if}
				<ThreadPhotos photos={here(network.service, index)} place={placeName(network.service, index)} {altLimit} dragType={PHOTO_DRAG_TYPE}
					onalt={describe} onremove={(url) => takeOff(network.service, url)} />
				{@render attached?.(index, network.service)}
			{/snippet}
		</ThreadComposer>
		{#if mentioned.length}
			<!-- Each mention as it goes out on each network: the person's handle there, which can be changed. -->
			<table class="handles" aria-label="Mentions on each network">
				<thead><tr><th scope="col">Mention</th>{#each networks as other (other.service)}<th scope="col">{other.name}</th>{/each}</tr></thead>
				<tbody>
					{#each mentioned as mention (mention)}
						<tr>
							<th scope="row">@{mention}</th>
							{#each networks as other (other.service)}
								<td><TextField label="@{mention} on {other.name}" hideLabel placeholder="@{mention}"
									value={shownHandle(mention, other.service)}
									onchange={(event: Event) => chooseHandle(mention, other.service, (event.currentTarget as HTMLInputElement).value)} /></td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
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
	.handles { width: 100%; border-collapse: collapse; font-size: var(--fs-sm); }
	.handles th { padding: var(--space-1) var(--space-2) var(--space-1) 0; color: var(--text-muted); font-weight: var(--fw-normal); text-align: start; white-space: nowrap; }
	.handles thead th { font-size: var(--fs-xs); letter-spacing: var(--tracking-wide); text-transform: uppercase; }
	.handles td { padding: var(--space-1) var(--space-2) var(--space-1) 0; width: 40%; }
	.mentions { display: flex; flex-wrap: wrap; gap: var(--space-1); }
	.handle { color: var(--text-muted); }
</style>
