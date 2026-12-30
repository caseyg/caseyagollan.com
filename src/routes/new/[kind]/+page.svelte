<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import { postAction } from '$lib/post-action';
	import { mediaUpload, uploadFailure } from '$lib/inline-image';
	import { Uploads } from '$lib/uploads.svelte';
	import MarkdownSource from '$lib/components/editor/MarkdownSource.svelte';
	import { rememberOwner } from '$lib/owner';
	import { CITE_KINDS, COMPOSER_KINDS, fieldsFromForm, isCiteKind, isComposerKind, type ComposerFields, type ComposerKind, type LegFields } from '$lib/composer-kinds';
	import { convertFields } from '$lib/post-type-change';
	import { formEntries, postEntries } from '$lib/post-form';
	import { readableSlug } from '$lib/post-slug';
	import PostTypeMenu from '$lib/components/composer/PostTypeMenu.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import Icon, { type IconName } from '$lib/components/ui/Icon.svelte';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import DraftsMenu from '$lib/components/composer/DraftsMenu.svelte';
	import HillMenu from '$lib/components/composer/HillMenu.svelte';
	import ComposerSidebar from '$lib/components/composer/ComposerSidebar.svelte';
	import ComposerMore from '$lib/components/composer/ComposerMore.svelte';
	import { composerDraftKey } from '$lib/draft-hill';
	import { draftRef } from '$lib/tag-outline';
	import { LiveDraft, isHubDraft, liveDraftPath } from '$lib/drafts-live';
	import { autosaver, blankFields, composerKey, dropLocalDraft, markSent, pruneComposerDrafts, readLocalDraft, sentAccepted, takeSent, writeLocalDraft } from '$lib/local-draft';
	import { DEFAULT_POSTING_SETTINGS } from '$lib/posting-settings';
	import Button from '$lib/components/ui/Button.svelte';
	import ComposerToolbar from '$lib/components/composer/ComposerToolbar.svelte';
	import UploadProgress from '$lib/components/composer/UploadProgress.svelte';
	import WritingCount from '$lib/components/composer/WritingCount.svelte';
	import SocialCopies from '$lib/components/composer/SocialCopies.svelte';
	import { SHARED_COPY_FIELD, copiesFromFields, copyField, copyNetworks, copyTextFromHtml } from '$lib/social-copies';
	import PostOptions from '$lib/components/composer/PostOptions.svelte';
	import VideoPosts from '$lib/components/composer/VideoPosts.svelte';
	import { isRunning, postVideos, type VideoPostStatus, type AwaitedCaption } from '$lib/video-post';
	import type { Awaiting } from '$lib/components/editor/awaited-pictures';
	import VideoTrimmer from '$lib/components/editor/VideoTrimmer.svelte';
	import { replaceVideo } from '$lib/video-trim';
	import PictureCropper from '$lib/components/editor/PictureCropper.svelte';
	import { canCrop } from '$lib/picture-crop';
	import ComposerHistory from '$lib/components/composer/ComposerHistory.svelte';
	import { VERSION_HISTORY, historyShown, type PostVersion } from '$lib/post-history';
	import { Notice, Page, PageHeader, CheckboxGroup, TagsField, ToggleChip } from '$lib/components/ui';
	import { parseTags } from '$lib/tag-list';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const PLACEHOLDERS: Partial<Record<ComposerKind, string>> = {
		note: 'What’s on your mind?', article: 'Tell your story…', reply: 'Write your reply', bookmark: 'Add a comment (optional)',
		repost: 'Add a comment (optional)', rsvp: 'Add a note (optional)', photo: 'Add a caption', video: 'Add a caption',
		event: 'Describe the event (optional)', review: 'What did you think?', itinerary: 'Add a note (optional)', food: 'How was it? (optional)', drink: 'How was it? (optional)',
		quotation: 'Why it stuck with you (optional)', issue: 'Describe the issue', collection: 'Introduce the collection (optional)', audio: 'Add a caption',
		checkin: 'What are you up to? (optional)', venue: 'Why it’s worth a visit (optional)', read: 'Thoughts so far (optional)', watch: 'What did you think? (optional)',
		listen: 'What did you think? (optional)', play: 'How’s it going? (optional)', jam: 'Why this one? (optional)', exercise: 'How did it feel? (optional)', recipe: 'The steps'
	};
	const CITE_TITLES: Record<string, string> = { read: 'What are you reading?', watch: 'What did you watch?', listen: 'What did you listen to?', play: 'What did you play?', jam: 'What song?' };
	const ACTIVITIES = ['run', 'walk', 'ride', 'swim', 'hike', 'row', 'yoga', 'climb', 'lift'];

	const kind = $derived(data.kind);
	const info = $derived(COMPOSER_KINDS[data.kind]);
	// What is written here is kept in this browser as it is typed (src/lib/local-draft.ts), under the open draft or as the one new post.
	// The draft open in the form. Save draft changes it where it stands: a new post becomes a draft, a draft gets its next version.
	let draft = $state(untrack(() => (data.signedIn ? data.draft : undefined)));
	let drafts = $state(untrack(() => (data.signedIn ? data.drafts : [])));
	let localKey = untrack(() => composerKey(data.signedIn ? data.draft?.id : undefined));
	const kept = untrack(() => {
		if (!browser || !data.signedIn) return undefined;
		// A post the server has just taken leaves no copy behind.
		const sent = takeSent();
		if (sent && sentAccepted(sent, { href: window.location.href, base: data.draft?.sha })) dropLocalDraft(sent.key);
		if (form && 'fields' in form) return undefined;
		// A copy of a draft is good only for the version it was started from; a share link starts a post of its own.
		if (data.draft) return readLocalDraft<ComposerFields>(localKey, data.draft.sha);
		return Object.keys(data.fields).length ? undefined : readLocalDraft<ComposerFields>(localKey);
	});
	const keptKind = untrack(() => (kept?.kind && isComposerKind(kept.kind) && kept.kind !== data.kind ? kept.kind : undefined));
	// The new post was being written as another type: it opens on that type's page. A draft's copy is carried to the type the draft is stored as.
	const elsewhere = untrack(() => (keptKind && !(data.signedIn && data.draft) ? keptKind : undefined));
	const restored = untrack(() => (!kept || elsewhere ? undefined : keptKind ? convertFields(keptKind, data.kind, kept.fields).fields : kept.fields));
	// A failed submit keeps what was typed; otherwise start from what was kept here, the draft or the share link.
	const initial: ComposerFields = untrack(() => (form && 'fields' in form ? form.fields as ComposerFields : undefined) ?? restored ?? (data.signedIn ? data.fields : {}));
	const value = (key: string) => typeof initial[key] === 'string' ? initial[key] as string : '';
	const emptyLeg = (): LegFields => ({ 'transit-type': 'air', operator: '', number: '', origin: '', destination: '', departure: '', arrival: '' });
	const startKind = untrack(() => data.kind);

	let content = $state(value('content'));
	// A new post starts in the format set on /account, whatever its type.
	let format = $state(value('format') || untrack(() => (data.signedIn ? data.defaultFormat : DEFAULT_POSTING_SETTINGS.format)));
	let location = $state(value('location'));
	let tags = $state(parseTags(value('category')));
	// The site's tags, fetched the first time the tags field opens.
	let knownTags = $state<string[]>([]);
	let tagsAsked = false;
	$effect(() => {
		if (!open.tags || tagsAsked) return;
		tagsAsked = true;
		void fetch('/tags.json').then(response => (response.ok ? response.json() : [])).then((names: unknown) => { if (Array.isArray(names)) knownTags = names.filter((name): name is string => typeof name === 'string'); }).catch(() => {});
	});
	let replyTo = $state(value('in-reply-to'));
	// An article's main image, chosen from the pictures in its text.
	let featured = $state(value('featured'));
	let syndicateTo = $state<string[]>((initial['syndicate-to'] as string[] | undefined) ?? []);
	// The social copies written by hand, once Customize is pressed; until then they follow the post.
	const startCopies = copiesFromFields(initial);
	let copies = $state(startCopies?.threads ?? null);
	let copiesLinked = $state(startCopies?.linked ?? true);
	let render = $state<typeof import('$lib/utils/renderContent').renderContentSync>();
	let photos = $state<{ url: string; alt: string }[]>(((initial.photo as string[] | undefined) ?? []).map((url, index) => ({ url, alt: (initial['photo-alt'] as string[] | undefined)?.[index] ?? '' })));
	let videos = $state<string[]>((initial.video as string[] | undefined) ?? []);
	let audio = $state<string[]>((initial.audio as string[] | undefined) ?? []);
	let children = $state<string[]>((initial.children as string[] | undefined)?.length ? initial.children as string[] : ['']);
	let legs = $state<LegFields[]>((initial.legs as LegFields[] | undefined)?.length ? initial.legs as LegFields[] : [emptyLeg()]);
	let rating = $state(value('rating'));
	// Whether visitors may scrub the post's versions once it is published, by its type unless set.
	let versionHistory = $state(untrack(() => historyShown(data.kind, { [VERSION_HISTORY]: value(VERSION_HISTORY) || undefined })));
	// A saved draft's versions, behind the history button; an earlier one is drawn in place of the editor.
	let showHistory = $state(false);
	let viewingOld = $state(false);
	// Optional fields stay out of sight until their icon is pressed, or they already hold a value.
	let open = $state({
		reply: startKind === 'note' && !!value('in-reply-to'), location: !!value('location'), tags: !!value('category'),
		options: false, photoUrl: false, copies: !!startCopies,
		place: !!(value('venue-url') || value('street-address') || value('locality') || value('region') || value('country-name'))
	});
	let postOptions = $state<PostOptions>();
	let sidebar = $state<ComposerSidebar>();
	let uploading = $state(0);
	// Pictures on their way into the text.
	let placing = $state(0);
	let richEditor = $state<{ insertFiles: (files: File[]) => void; replace: (markdown: string) => void }>();
	// What the job turning a video into this post is about to put in the text, whose room the editor holds.
	let videoStatus = $state.raw<VideoPostStatus>();
	const awaiting = $derived.by((): Awaiting | undefined => {
		if (!isRunning(videoStatus) || !videoStatus || !('pictures' in videoStatus) || !videoStatus.pictures) return undefined;
		return { video: videoStatus.video, ...videoStatus.pictures, writing: videoStatus.state === 'words' };
	});
	let videoCaption = $state.raw<AwaitedCaption>();
	const streaming = $derived(awaiting ? { caption: videoCaption, heard: videoStatus?.state === 'words' ? videoStatus.heard : undefined } : undefined);
	let cropper = $state<PictureCropper>();
	let trimmer = $state<VideoTrimmer>();
	/** A video being turned into this post stays as it is until that is done. */
	const trims = (src: string) => (isRunning(videoStatus) ? undefined : () => void trimmer?.trim(src));
	function trimmed(from: string, to: string, later: number, length: number) {
		videos = videos.map(video => (video === from ? to : video));
		const text = replaceVideo(content, from, to, later, length);
		if (text !== content) rewrite(text);
	}
	let sourceField = $state<{ insertFiles: (files: File[]) => unknown; replace: (text: string, move: (offset: number) => number) => void }>();
	// Save draft, done without leaving the page.
	let saving = $state<'no' | 'saving' | 'saved'>('no');
	let failure = $state('');
	// An in-place save answers what the address said about the last page load.
	let fresh = $state(false);
	let uploadError = $state('');
	let locating = $state(false);
	let locationError = $state('');
	let submitting = $state(false);
	// Disabling the buttons on submit drops the clicked button's name/value from the form data, so carry it in a hidden field.
	let intent = $state('');
	let photoUrl = $state('');
	let photoInput: HTMLInputElement | undefined = $state();
	let videoInput: HTMLInputElement | undefined = $state();
	let audioInput: HTMLInputElement | undefined = $state();

	let attribution = $state(untrack(() => value('ai-attribution')));
	let Editor = $state<typeof import('$lib/components/MarkdownEditor.svelte').default>();
	let source = $state(false);
	const rich = $derived(!!Editor && format === 'markdown' && !source);

	const hasContent = $derived(kind !== 'like');
	// A photo post is its photos; every other post takes pictures into its text, where the cursor is.
	const inText = $derived(hasContent && kind !== 'photo');
	const hasPhotos = $derived(data.signedIn && data.mediaEnabled && !['like', 'repost', 'video', 'audio', 'itinerary', 'event', 'issue', 'collection'].includes(kind));
	const hasLocation = $derived(['note', 'photo', 'article', 'reply', 'food', 'drink', 'review', 'video', 'audio', 'exercise'].includes(kind));
	/** Checkins and venues are places: their name is shown, the address waits behind the pin. */
	const isPlace = $derived(kind === 'checkin' || kind === 'venue');
	const limit = $derived(syndicateTo.some(uid => uid.endsWith('/bluesky')) ? 300 : syndicateTo.some(uid => uid.endsWith('/mastodon')) ? 500 : 0);
	const networks = $derived(kind === 'like' || kind === 'repost' ? [] : copyNetworks(syndicateTo));
	/** The post as plain text, as a copy of it starts and as its thread is cut from. */
	function postText() {
		const title = typeof document === 'undefined' ? '' : formEntries('composer').find(([name]) => name === 'name')?.[1].trim() ?? '';
		const text = format === 'text' || !render ? content.trim() : copyTextFromHtml(render(content, format as 'markdown' | 'html'));
		return [title, text].filter(Boolean).join('\n\n');
	}
	const copySource = $derived(copies && open.copies ? { text: postText() } : undefined);
	async function customize() {
		if (copies) { open.copies = !open.copies; return; }
		render ??= (await import('$lib/utils/renderContent')).renderContentSync;
		const text = postText();
		copies = { bluesky: [text], mastodon: [text] };
		open.copies = true;
		await tick();
		document.getElementById(`copy-${networks[0]?.service}-0`)?.focus();
	}
	/** The fields that name a post, first found first: a slug is made from the first one filled in. */
	const TITLE_FIELDS = ['name', 'venue-name', 'cite-name', 'item-name', 'food-name', 'activity'];
	const titleOf = (entries: [string, string][]) => TITLE_FIELDS.map(key => entries.find(([name]) => name === key)?.[1].trim()).find(Boolean) ?? '';
	let titled = $state(titleOf(TITLE_FIELDS.map(key => [key, value(key)])));
	const suggestedSlug = $derived(readableSlug(titled, content));
	function typed(event: Event) {
		keep.touch();
		live?.touch();
		if (TITLE_FIELDS.includes((event.target as HTMLInputElement | null)?.name ?? '')) titled = titleOf(formEntries('composer'));
	}
	const published = $derived(page.url.searchParams.get('published'));
	// What the delete question calls the open draft.
	const draftTitle = $derived((draft ? drafts.find(item => item.id === draft?.id)?.title : undefined) ?? 'Untitled');
	const bookmarklet = $derived(`javascript:(()=>{location.href=${JSON.stringify(`${page.url.origin}/new/bookmark/?url=`)}+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title)+'&selection='+encodeURIComponent(String(getSelection()))})()`);

	const keep = autosaver(() => {
		if (!data.signedIn) return;
		const fields = fieldsFromForm(new URLSearchParams(formEntries('composer')));
		if (!draft && blankFields(fields)) dropLocalDraft(localKey);
		else writeLocalDraft(localKey, fields, { kind, base: draft?.sha });
	});
	// Uploads, removed attachments and the rich editor change the post without an input event on the form.
	let watching = false;
	$effect(() => {
		JSON.stringify([content, format, location, tags, replyTo, featured, rating, syndicateTo, photos, videos, audio, children, legs]);
		if (watching) { keep.touch(); live?.touch(); }
	});

	/**
	 * A draft on the Otso drafts hub is written live (src/lib/drafts-live.ts): its title and words
	 * sync with every other device that has it open as they are typed, and the form's version
	 * (`draft-sha`) follows, so Save draft and Publish build on what this page shows.
	 */
	let live: LiveDraft | undefined;
	let liveFor = '';
	const titleField = () => document.querySelector<HTMLInputElement>('#composer input[name="name"]');
	/** Puts an earlier version's title and words back in the form, kept and synced as if typed; Save draft keeps them. */
	function restoreVersion(version: PostVersion) {
		const title = titleField();
		if (title && version.title !== undefined) { title.value = version.title; titled = titleOf(formEntries('composer')); }
		if (version.format) format = version.format;
		rewrite(version.content);
	}
	/** Changes the whole text at once, kept and synced as if typed. */
	function rewrite(text: string) {
		if (rich && richEditor) { content = text; richEditor.replace(text); }
		else if (sourceField) sourceField.replace(text, () => 0);
		else content = text;
		keep.touch();
		live?.touch();
	}
	async function goLive(id: string | undefined, version: string | undefined) {
		if (!browser || !data.signedIn || !data.liveDrafts || !isHubDraft(id) || !version || liveFor === id) return;
		live?.stop();
		live = undefined;
		liveFor = id;
		let automerge: Awaited<ReturnType<typeof import('$lib/drafts-live-browser').loadAutomerge>>;
		try { automerge = await (await import('$lib/drafts-live-browser')).loadAutomerge(); }
		catch { liveFor = ''; return; }
		if (liveFor !== id) return;
		const address = new URL(liveDraftPath(id), window.location.href);
		address.protocol = address.protocol === 'https:' ? 'wss:' : 'ws:';
		live = new LiveDraft({
			automerge, version,
			connect: () => new WebSocket(address),
			read: () => ({ title: titleField()?.value, body: content }),
			apply: (text, moves) => {
				const title = titleField();
				if (title && text.title !== undefined && title.value !== text.title) {
					const focused = document.activeElement === title;
					const { selectionStart, selectionEnd } = title;
					title.value = text.title;
					if (focused) title.setSelectionRange(moves.title(selectionStart ?? 0), moves.title(selectionEnd ?? 0));
					titled = titleOf(formEntries('composer'));
				}
				if (text.body !== content) {
					if (rich && richEditor) { content = text.body; richEditor.replace(text.body); }
					else if (sourceField) sourceField.replace(text.body, moves.body);
					else content = text.body;
				}
				keep.touch();
			},
			onversion: next => { if (draft?.id === id && next) draft.sha = next; }
		}).start();
	}
	onMount(() => () => { live?.stop(); liveFor = ''; });

	onMount(() => {
		if (!data.signedIn) return;
		rememberOwner(true);
		if (elsewhere) { window.location.replace(`/new/${elsewhere}/`); return; }
		if (data.draftsEnabled && !data.draftsError) pruneComposerDrafts(data.drafts.map(draft => draft.id));
		void goLive(draft?.id, draft?.sha);
		if (copies) void import('$lib/utils/renderContent').then(module => { render = module.renderContentSync; });
		void tick().then(() => {
			watching = true;
			// What a failed submit or a change of type handed back has not been saved anywhere.
			if (form && 'fields' in form) keep.touch();
		});
		void Promise.all([import('$lib/components/MarkdownEditor.svelte'), import('$lib/markdown-editor')]).then(([module, markdown]) => {
			source = format === 'markdown' && !!content && !markdown.roundTrips(content);
			Editor = module.default;
		}).catch(() => { /* The Markdown textarea remains usable. */ });
	});

	async function reveal(panel: keyof typeof open, id: string) {
		open[panel] = !open[panel];
		if (!open[panel]) return;
		await tick();
		const target = document.getElementById(id);
		// A field takes the cursor; a panel of several things is only brought into view, clear of the toolbar.
		if (target?.matches('input, textarea')) target.focus(); else target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
	}

	const uploads = new Uploads();
	const send = untrack(() => mediaUpload(data.signedIn ? data.csrf : '', fetch, uploads.watch));

	/** Attaches files to the post, outside its text: a photo post's photos, a video, a recording. */
	async function upload(files: FileList | File[] | null, target: 'photo' | 'video' | 'audio') {
		if (!files?.length || !data.signedIn) return;
		uploadError = '';
		for (const file of Array.from(files)) {
			uploading++;
			try {
				const location = await send(file);
				if (target === 'photo') photos.push({ url: location, alt: '' }); else if (target === 'video') videos.push(location); else audio.push(location);
			} catch (cause) { uploadError = uploadFailure(file, cause); }
			finally { uploading--; }
		}
	}

	/** Pictures chosen with the image button: into the text where the cursor is, or onto a photo post. */
	function addPictures(files: FileList | null) {
		if (!files?.length) return;
		if (!inText) void upload(files, 'photo');
		else if (rich) richEditor?.insertFiles(Array.from(files));
		else void sourceField?.insertFiles(Array.from(files));
	}

	/**
	 * Save draft without leaving the page: the form as it stands goes to the `save` action, and the
	 * answer's id and version become the open draft. The address is rewritten to the draft's, and the
	 * copy kept in this browser goes, unless more was written while the save was on its way.
	 */
	let saved: ReturnType<typeof setTimeout> | undefined;
	async function saveDraft() {
		if (!data.signedIn || saving === 'saving') return;
		keep.cancel();
		// What was typed reaches the hub first, so the version sent is one it holds.
		if (live) { saving = 'saving'; await live.settle(); await tick(); }
		const entries = formEntries('composer').filter(([name]) => name !== 'intent');
		const sent = JSON.stringify(fieldsFromForm(new URLSearchParams(entries)));
		clearTimeout(saved);
		saving = 'saving';
		failure = '';
		type Saved = { draft: { id: string; sha: string; kind: ComposerKind; title: string; created: string; updated: string } };
		const result = await postAction<Saved, { message?: string }>(entries, `${window.location.pathname}?/save`);
		if (result.type !== 'success' || !result.data?.draft) {
			saving = 'no';
			failure = (result.type === 'failure' && result.data?.message) || 'The draft could not be saved. What you wrote is kept in this browser; try again.';
			// Still unsaved: the copy in this browser stays as it is.
			keep.touch();
			return;
		}
		const { id, sha, title, created, updated } = result.data.draft;
		dropLocalDraft(localKey);
		localKey = composerKey(id);
		draft = { id, sha, created, updated };
		drafts = [{ ...drafts.find(item => item.id === id), id, kind, title, updated }, ...drafts.filter(item => item.id !== id)];
		fresh = true;
		await tick();
		// Written while the save was on its way: kept here against the version just saved.
		const now = fieldsFromForm(new URLSearchParams(formEntries('composer')));
		if (JSON.stringify(now) !== sent) writeLocalDraft(localKey, now, { kind, base: sha }); else dropLocalDraft(localKey);
		try { replaceState(`${window.location.pathname}?draft=${encodeURIComponent(id)}`, page.state); } catch { /* The address is rewritten by the next save. */ }
		saving = 'saved';
		saved = setTimeout(() => { saving = 'no'; }, 2000);
		void goLive(id, sha);
	}

	/** Videos the post can be written from, once it is Markdown: their words go into the draft on the hub. */
	const filmed = $derived(data.signedIn && data.videoPosts && data.liveDrafts && hasContent && format === 'markdown' ? postVideos(videos, content) : []);
	/** Saves the post and opens it live, so what is written into the draft elsewhere shows here. */
	async function openLive(): Promise<string | undefined> {
		await saveDraft();
		return failure ? undefined : draft?.id;
	}

	let liveSettled = false;
	function submit(event: SubmitEvent) {
		const pressed = (event.submitter as HTMLButtonElement | null)?.value ?? 'publish';
		if (pressed === 'save') { event.preventDefault(); void saveDraft(); return; }
		// Publishing a live draft waits until the hub has what was typed, then posts the form as pressed.
		if (live && !liveSettled) {
			event.preventDefault();
			const form = event.currentTarget as HTMLFormElement, submitter = event.submitter as HTMLElement | null;
			failure = '';
			void live.settle().then(() => tick())
				// A form asked to submit while its submit event is still being handled ignores the ask, so it waits for a task of its own.
				.then(() => new Promise(resolve => setTimeout(resolve)))
				.then(() => {
					liveSettled = true;
					try { form.requestSubmit(submitter); } finally { liveSettled = false; }
					// A field the browser points out stops it; anything else that stops it is said here.
					if (!submitting && form.checkValidity()) failure = 'The post could not be sent. What you wrote is kept; try again.';
				})
				.catch(() => { failure = 'The post could not be sent. What you wrote is kept; try again.'; });
			return;
		}
		keep.flush();
		markSent({ key: localKey, from: window.location.href, base: draft?.sha });
		intent = pressed;
		submitting = true;
	}

	/**
	 * Changes the post being written to another type. The form as typed is posted to the new
	 * type's page, which answers with the form filled in for that type; nothing is saved by it.
	 */
	const retype = (to: ComposerKind) => postEntries([...formEntries('composer').filter(([name]) => name !== 'intent'), ['from', kind]],
		`/new/${to}/?/retype${draft ? `&draft=${encodeURIComponent(draft.id)}` : ''}`);

	function locate() {
		if (!navigator.geolocation) { locationError = 'This browser cannot share its location.'; return; }
		locating = true; locationError = '';
		navigator.geolocation.getCurrentPosition(position => {
			const { latitude, longitude, accuracy } = position.coords;
			location = `geo:${latitude.toFixed(5)},${longitude.toFixed(5)};u=${Math.round(accuracy)}`;
			locating = false;
		}, () => { locationError = 'Your location could not be found.'; locating = false; }, { enableHighAccuracy: true, timeout: 15000 });
	}
</script>

<svelte:window onpagehide={keep.flush} onkeydown={event => { if (data.signedIn && data.draftsEnabled && event.key === 's' && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) { event.preventDefault(); if (!submitting && uploading + placing === 0) void saveDraft(); } }} />
<svelte:document onvisibilitychange={() => { if (document.hidden) keep.flush(); }} />

<svelte:head>
	<title>New {info.label.toLowerCase()} — Casey Gollan</title>
	<meta name="robots" content="noindex,nofollow" />
	<!-- Without JavaScript the icons cannot open their fields, so show every field. -->
	<noscript><style>.composer [hidden].panel { display: flex !important; }</style></noscript>
</svelte:head>

{#snippet beside()}<ComposerSidebar bind:this={sidebar} current={draft ? draftRef(draft.id) : undefined} {tags} onneed={saveDraft} />{/snippet}

<Page as="main" class="compose-page" aside={data.signedIn ? beside : undefined} asideLabel="Pinned posts and series">
	{#if !data.signedIn}
		<PageHeader trail={[{ label: 'Casey Gollan', href: '/', icon: '👋' }]} />
		<OwnerSignIn title="Sign in to post" />
	{:else}
		<ComposerBar close={{ href: '/posts/edit/', label: 'Close' }}>
			<PostTypeMenu {kind} notes={to => convertFields(kind, to, fieldsFromForm(new URLSearchParams(formEntries('composer')))).notes} onchange={retype} />
			{#snippet tools()}
				<HillMenu currentKey={draft ? composerDraftKey(draft.id) : undefined} fresh={fresh || page.url.searchParams.has('saved')} onoutline={() => void sidebar?.refresh()} />
				<DraftsMenu drafts={data.draftsEnabled ? drafts : undefined} error={data.draftsError} content={data.contentDrafts} series={data.draftSeries} currentId={draft?.id} csrf={data.csrf} back={draft?.id ? `/new/${data.kind}/?draft=${draft.id}` : `/new/${data.kind}/`} />
				{#if draft}<ComposerMore draft={{ title: draftTitle }} remove={{ action: '?/discard', fields: { csrf: data.csrf, id: draft.id } }} />{/if}
			{/snippet}
			{#snippet actions()}
				{#if data.draftsEnabled}
					<!-- Pressing it leaves the cursor in the text. -->
					<Button type="submit" form="composer" name="intent" value="save" formnovalidate onmousedown={(event: MouseEvent) => event.preventDefault()} disabled={submitting || saving === 'saving' || uploading + placing > 0}>{saving === 'saving' ? 'Saving…' : saving === 'saved' ? 'Saved' : 'Save draft'}</Button>
				{/if}
				<Button variant="primary" type="submit" form="composer" name="intent" value="publish" disabled={submitting || saving === 'saving' || uploading + placing > 0}>{submitting && intent === 'publish' ? 'Posting…' : 'Publish'}</Button>
			{/snippet}
		</ComposerBar>

		{#if failure}<Notice tone="error">{failure}</Notice>
		{:else if fresh}<!-- Saved here since: the button says so, and what the address said of the last page is done with. -->
		{:else if form?.message}<Notice tone="error">{form.message}</Notice>
		{:else if published}<Notice>Posted. <a href={published}>It will appear here</a> after the site rebuilds, usually within a few minutes.{#if page.url.searchParams.has('draft-kept')} The draft could not be removed; delete it from Drafts.{/if}</Notice>
		{:else if page.url.searchParams.has('saved')}<Notice>Draft saved.</Notice>
		{:else if page.url.searchParams.has('deleted')}<Notice>{page.url.searchParams.get('deleted') === 'post' ? 'Post deleted.' : 'Draft deleted.'}</Notice>{/if}

		<form id="composer" class="composer" method="POST" action="?/submit" oninput={typed} onchange={keep.touch} onsubmit={submit}>
			{#if intent}<input type="hidden" name="intent" value={intent} />{/if}
			<input type="hidden" name="csrf" value={data.csrf} />
			{#if draft}
				<input type="hidden" name="draft-id" value={draft.id} />
				<input type="hidden" name="draft-sha" value={draft.sha} />
			{/if}

			{#snippet target(name: string, label: string, icon: IconName, required = true)}
				<label class="target"><Icon name={icon} size={18} /><span class="visually-hidden">{label}</span>
					<input {name} type="url" value={value(name)} placeholder={label} {required} autocomplete="off" spellcheck="false" />
				</label>
			{/snippet}
			{#if kind === 'reply'}{@render target('in-reply-to', 'URL you are replying to', 'reply')}
			{:else if kind === 'rsvp'}{@render target('in-reply-to', 'Event URL', 'calendar')}
			{:else if kind === 'bookmark'}{@render target('bookmark-of', 'URL to bookmark', 'link')}
			{:else if kind === 'like'}{@render target('like-of', 'URL of the post you like', 'heart')}
			{:else if kind === 'repost'}{@render target('repost-of', 'URL of the post to repost', 'repost')}
			{:else if kind === 'issue'}{@render target('in-reply-to', 'Repository URL', 'github')}{/if}

			{#if kind === 'note'}
				<label class="target panel" hidden={!open.reply}><Icon name="reply" size={18} /><span class="visually-hidden">Reply to</span>
					<input id="field-reply" name="in-reply-to" type="url" bind:value={replyTo} placeholder="Replying to a URL (optional)" autocomplete="off" spellcheck="false" />
				</label>
			{/if}

			{#if kind === 'rsvp'}
				<fieldset class="segmented"><legend class="visually-hidden">RSVP</legend>
					{#each [['yes', 'Going'], ['maybe', 'Maybe'], ['interested', 'Interested'], ['no', 'Can’t go']] as [answer, label] (answer)}
						<label><input type="radio" name="rsvp" value={answer} checked={value('rsvp') === answer} required /><span>{label}</span></label>
					{/each}
				</fieldset>
			{/if}

			{#if kind === 'article' || kind === 'event' || kind === 'issue' || kind === 'collection' || kind === 'venue' || kind === 'recipe'}
				{@const label = { event: 'Event name', issue: 'Issue title', collection: 'Collection title', venue: 'Venue name', recipe: 'Recipe name' }[kind as string] ?? 'Title'}
				<input class="title" name="name" hidden={viewingOld} value={value('name')} placeholder={label} aria-label={label} required autocomplete="off" />
			{:else if kind === 'audio'}
				<input class="title small" name="name" hidden={viewingOld} value={value('name')} placeholder="Title (optional)" aria-label="Title" autocomplete="off" />
			{:else if kind === 'checkin'}
				<input class="title" name="venue-name" value={value('venue-name')} placeholder="Where are you?" aria-label="Where you are" required autocomplete="off" />
			{:else if isCiteKind(kind)}
				<input class="title" name="cite-name" value={value('cite-name')} placeholder={CITE_TITLES[kind]} aria-label="Title" required autocomplete="off" />
				<input class="subtitle" name="cite-author" value={value('cite-author')} placeholder="{CITE_KINDS[kind]} (optional)" aria-label={CITE_KINDS[kind]} autocomplete="off" />
			{:else if kind === 'exercise'}
				<input class="title" name="activity" list="activities" value={value('activity')} placeholder="What did you do?" aria-label="Activity" required autocomplete="off" />
				<datalist id="activities">{#each ACTIVITIES as activity (activity)}<option value={activity}></option>{/each}</datalist>
				<div class="grid two">
					<label class="mini">Distance<input name="distance" value={value('distance')} placeholder="5 km" autocomplete="off" /></label>
					<label class="mini">Minutes<input name="duration" type="number" min="1" step="1" inputmode="numeric" value={value('duration')} /></label>
				</div>
			{:else if kind === 'bookmark'}
				<input class="title small" name="name" hidden={viewingOld} value={value('name')} placeholder="Title" aria-label="Title" autocomplete="off" />
			{:else if kind === 'food' || kind === 'drink'}
				<input class="title" name="food-name" value={value('food-name')} placeholder={kind === 'food' ? 'What did you eat?' : 'What did you drink?'} aria-label={kind === 'food' ? 'What you ate' : 'What you drank'} required autocomplete="off" />
			{/if}
			{#if kind === 'article' && featured}<input type="hidden" name="featured" value={featured} />{/if}
			{#if kind === 'article'}<input class="subtitle" name="summary" value={value('summary')} placeholder="Summary (optional)" aria-label="Summary" autocomplete="off" />{/if}

			{#if kind === 'event'}
				<div class="grid two">
					<label class="mini">Starts<input name="start" type="datetime-local" value={value('start')} required /></label>
					<label class="mini">Ends<input name="end" type="datetime-local" value={value('end')} /></label>
				</div>
				<label class="target"><Icon name="pin" size={18} /><span class="visually-hidden">Venue</span><input name="location-name" value={value('location-name')} placeholder="Venue (optional)" autocomplete="off" /></label>
			{/if}

			{#if kind === 'review'}
				<input class="title" name="item-name" value={value('item-name')} placeholder="What are you reviewing?" aria-label="What you are reviewing" required autocomplete="off" />
				<label class="target"><Icon name="link" size={18} /><span class="visually-hidden">Its URL</span><input name="item-url" type="url" value={value('item-url')} placeholder="Its URL (optional)" autocomplete="off" spellcheck="false" /></label>
				<fieldset class="stars"><legend class="visually-hidden">Rating</legend>
					{#each [1, 2, 3, 4, 5] as stars (stars)}
						<label class:on={Number(rating) >= stars} title="{stars} of 5"><input type="radio" name="rating" value={String(stars)} bind:group={rating} /><Icon name="star" size={24} /><span class="visually-hidden">{stars} of 5 stars</span></label>
					{/each}
				</fieldset>
			{/if}

			{#if kind === 'read'}
				<fieldset class="segmented"><legend class="visually-hidden">Where you are in it</legend>
					{#each [['to-read', 'Want to read'], ['reading', 'Reading'], ['finished', 'Finished']] as [status, label] (status)}
						<label><input type="radio" name="read-status" value={status} checked={(value('read-status') || 'finished') === status} required /><span>{label}</span></label>
					{/each}
				</fieldset>
			{/if}

			{#if kind === 'quotation'}
				<textarea class="body quote" name="quote" placeholder="The quotation" aria-label="Quotation" rows="3">{value('quote')}</textarea>
				<div class="grid two">
					<label class="mini">Who said it<input name="cite-author" value={value('cite-author')} placeholder="Optional" autocomplete="off" /></label>
					<label class="mini">Where<input name="cite-name" value={value('cite-name')} placeholder="Book, article or talk" autocomplete="off" /></label>
				</div>
			{/if}
			{#if kind === 'quotation' || isCiteKind(kind)}
				<label class="target"><Icon name="link" size={18} /><span class="visually-hidden">Its URL</span>
					<input name="cite-url" type="url" value={value('cite-url')} placeholder={kind === 'quotation' ? 'Source URL (optional)' : 'Its URL (optional)'} autocomplete="off" spellcheck="false" />
				</label>
			{/if}

			{#if isPlace}
				<div class="panel place" hidden={!open.place}>
					<label class="target"><Icon name="link" size={18} /><span class="visually-hidden">Venue URL</span><input id="field-place" name="venue-url" type="url" value={value('venue-url')} placeholder="Its website (optional)" autocomplete="off" spellcheck="false" /></label>
					<div class="grid two">
						<label class="mini">Street address<input name="street-address" value={value('street-address')} autocomplete="off" /></label>
						<label class="mini">City<input name="locality" value={value('locality')} autocomplete="off" /></label>
						<label class="mini">Region<input name="region" value={value('region')} autocomplete="off" /></label>
						<label class="mini">Country<input name="country-name" value={value('country-name')} autocomplete="off" /></label>
					</div>
				</div>
				<input type="hidden" name="location" value={location} />
				{#if location}<p class="hint">Coordinates added. <button class="link" type="button" onclick={() => { location = ''; }}>Remove</button></p>{/if}
				{#if locationError}<p class="hint">{locationError}</p>{/if}
			{/if}

			{#if kind === 'collection'}
				{#each children as _, index (index)}
					<div class="row">
						<label class="target grow"><Icon name="link" size={18} /><span class="visually-hidden">Link {index + 1}</span><input name="child" type="url" bind:value={children[index]} placeholder="A link" required={index === 0} autocomplete="off" spellcheck="false" /></label>
						{#if children.length > 1}<Button variant="icon" size="sm" icon="close" label="Remove link {index + 1}" onclick={() => children.splice(index, 1)} />{/if}
					</div>
				{/each}
				{#if children.length < 100}<span class="add"><Button variant="quiet" icon="plus" onclick={() => children.push('')}>Add link</Button></span>{/if}
			{/if}

			{#if kind === 'recipe'}
				<textarea class="body" name="ingredients" placeholder="Ingredients, one per line" aria-label="Ingredients" rows="4" required>{value('ingredients')}</textarea>
				<div class="grid two">
					<label class="mini">Makes<input name="yield" value={value('yield')} placeholder="4 servings" autocomplete="off" /></label>
					<label class="mini">Minutes<input name="duration" type="number" min="1" step="1" inputmode="numeric" value={value('duration')} /></label>
				</div>
			{/if}

			{#if kind === 'itinerary'}
				{#each legs as leg, index (index)}
					<fieldset class="leg"><legend class="visually-hidden">Leg {index + 1}</legend>
						<div class="grid three">
							<label class="mini">Mode<select name="leg-transit-type" bind:value={leg['transit-type']}>{#each ['air', 'train', 'bus', 'boat', 'car', 'generic'] as mode (mode)}<option value={mode}>{mode}</option>{/each}</select></label>
							<label class="mini">Operator<input name="leg-operator" bind:value={leg.operator} autocomplete="off" /></label>
							<label class="mini">Number<input name="leg-number" bind:value={leg.number} autocomplete="off" /></label>
						</div>
						<div class="grid two">
							<label class="mini">From<input name="leg-origin" bind:value={leg.origin} required autocomplete="off" /></label>
							<label class="mini">To<input name="leg-destination" bind:value={leg.destination} required autocomplete="off" /></label>
							<label class="mini">Departs<input name="leg-departure" type="datetime-local" bind:value={leg.departure} required /></label>
							<label class="mini">Arrives<input name="leg-arrival" type="datetime-local" bind:value={leg.arrival} required /></label>
						</div>
						{#if legs.length > 1}<span class="remove-leg"><Button variant="icon" size="sm" icon="close" label="Remove leg {index + 1}" onclick={() => legs.splice(index, 1)} /></span>{/if}
					</fieldset>
				{/each}
				<span class="add"><Button variant="quiet" icon="plus" onclick={() => legs.push(emptyLeg())}>Add leg</Button></span>
			{/if}

			{#if draft}<ComposerHistory source={{ draft: draft.id }} bind:open={showHistory} bind:viewing={viewingOld} onrestore={restoreVersion} timeZone={data.timeZone} />{/if}
			{#if hasContent}
				{#if rich && Editor}
					<div class="rich" hidden={viewingOld}><Editor bind:this={richEditor} bind:value={content} bind:attribution label="Content" bare upload={inText && hasPhotos ? send : undefined} attach={kind === 'photo' && hasPhotos ? files => void upload(files, 'photo') : undefined} bind:uploading={placing} {awaiting} {streaming} ontrim={inText && hasPhotos ? trims : undefined} onerror={message => { uploadError = message; }} bind:mainImage={() => (kind === 'article' ? featured : undefined), src => { featured = src ?? ''; }} /></div>
				{/if}
				<div hidden={rich || viewingOld}>
					<MarkdownSource bind:this={sourceField} links={format === 'markdown'} bind:value={content} label="Content" placeholder={PLACEHOLDERS[kind]} rows={kind === 'article' ? 12 : 4} mono={format !== 'text'} long={kind === 'article'} upload={inText && hasPhotos ? send : undefined} attach={kind === 'photo' && hasPhotos ? files => void upload(files, 'photo') : undefined} bind:uploading={placing} onerror={message => { uploadError = message; }} />
				</div>
			{/if}

			{#if photos.length || videos.length || audio.length}
				<ul class="attachments">
					{#each photos as photo, index (photo.url)}
						<li>
							<img src={photo.url} alt={photo.alt} />
							<input type="hidden" name="photo" value={photo.url} />
							<input class="alt" name="photo-alt" bind:value={photo.alt} placeholder="Alt text" aria-label="Alt text for photo {index + 1}" autocomplete="off" />
							{#if canCrop(photo.url)}<button class="crop" type="button" aria-label="Crop photo {index + 1}" onclick={() => cropper?.crop(photo.url, src => { photo.url = src; })}><Icon name="crop" size={14} /></button>{/if}
							<button class="remove" type="button" aria-label="Remove photo {index + 1}" onclick={() => photos.splice(index, 1)}><Icon name="close" size={14} /></button>
						</li>
					{/each}
					{#each audio as clip, index (clip)}
						<li class="wide">
							<audio src={clip} preload="metadata" controls></audio>
							<input type="hidden" name="audio" value={clip} />
							<button class="remove" type="button" aria-label="Remove audio {index + 1}" onclick={() => audio.splice(index, 1)}><Icon name="close" size={14} /></button>
						</li>
					{/each}
					{#each videos as video, index (video)}
						<li>
							<!-- svelte-ignore a11y_media_has_caption -->
							<video src={video} preload="metadata" controls></video>
							<input type="hidden" name="video" value={video} />
							<button class="remove" type="button" aria-label="Remove video {index + 1}" onclick={() => videos.splice(index, 1)}><Icon name="close" size={14} /></button>
							{#if data.mediaEnabled && trims(video)}<button class="crop" type="button" aria-label="Trim video {index + 1}" onclick={trims(video)}><Icon name="scissors" size={14} /></button>{/if}
						</li>
					{/each}
				</ul>
			{/if}
			{#if data.signedIn && filmed.length}<VideoPosts videos={filmed} markdown={content} draft={isHubDraft(draft?.id) ? draft?.id : undefined} csrf={data.csrf} ready={openLive} onstatus={status => { videoStatus = status; }} oncaption={caption => { videoCaption = caption; }} onarrange={rewrite} ontrim={src => trims(src)?.()} disabled={submitting || saving === 'saving' || uploading + placing > 0} />{/if}
			{#if hasContent}<VideoTrimmer bind:this={trimmer} csrf={data.signedIn ? data.csrf : ''} onreplace={trimmed} />{/if}
			{#if photos.length}<PictureCropper bind:this={cropper} upload={send} />{/if}
			<UploadProgress uploads={uploads.list} />
			{#if uploading > uploads.list.length}<p class="hint" aria-live="polite">Uploading…</p>{/if}
			{#if uploadError}<Notice tone="error">{uploadError}</Notice>{/if}
			{#if kind === 'photo' && !photos.length}<p class="hint">Add photos with the image button below.</p>{/if}
			{#if kind === 'video' && !videos.length}<p class="hint">Add a video with the video button below.</p>{/if}
			{#if kind === 'audio' && !audio.length}<p class="hint">Add a recording with the microphone button below.</p>{/if}

			{#if hasPhotos && !inText}
				<div class="panel row" hidden={!open.photoUrl}>
					<label class="target grow"><Icon name="link" size={18} /><span class="visually-hidden">Photo URL</span><input id="field-photo-url" type="url" bind:value={photoUrl} placeholder="Add a photo by URL" autocomplete="off" spellcheck="false" /></label>
					<Button variant="quiet" disabled={!photoUrl} onclick={() => { photos.push({ url: photoUrl, alt: '' }); photoUrl = ''; open.photoUrl = false; }}>Add</Button>
				</div>
			{/if}
			{#if hasLocation}
				<div class="panel row" hidden={!open.location}>
					<label class="target grow"><Icon name="pin" size={18} /><span class="visually-hidden">Location</span><input id="field-location" name="location" bind:value={location} placeholder="Add a place" autocomplete="off" /></label>
					<Button variant="icon" icon="locate" label="Use current location" disabled={locating} onclick={locate} />
				</div>
				{#if locationError}<p class="hint">{locationError}</p>{/if}
			{/if}
			<div class="panel" hidden={!open.tags}>
				<TagsField label="Tags" icon="hash" id="field-tags" name="category" bind:value={tags} suggestions={knownTags} placeholder="Add tags" />
			</div>
			<PostOptions bind:this={postOptions} bind:open={open.options} bind:format={() => (hasContent ? format : undefined), next => { if (next) format = next; }} bind:source={() => (Editor && hasContent ? source : undefined), next => { source = !!next; }} headline={kind === 'review' ? value('name') : undefined} slug={value('slug')} {suggestedSlug} published={value('published')} timeZone={data.timeZone} text={content} bind:attribution={() => (hasContent ? attribution : undefined), next => { attribution = next ?? ''; }} bind:history={versionHistory} />

			{#if copies}
				<div class="panel" hidden={!open.copies}>
					<SocialCopies {networks} bind:threads={() => copies!, threads => { copies = threads; }} bind:linked={copiesLinked} names={copyField} sharedName={SHARED_COPY_FIELD}
						id="copy" source={copySource} framed onremove={() => { copies = null; open.copies = false; }} />
				</div>
			{/if}

			<ComposerToolbar>
				{#if hasPhotos}
					<Button variant="icon" icon="image" label={inText ? 'Add images or videos' : 'Add photos'} onclick={() => photoInput?.click()} />
					<input bind:this={photoInput} class="visually-hidden" tabindex="-1" type="file" accept={inText ? 'image/jpeg,image/png,image/gif,image/webp,image/avif,video/mp4,video/quicktime,video/webm' : 'image/jpeg,image/png,image/gif,image/webp,image/avif'} multiple onchange={event => { addPictures(event.currentTarget.files); event.currentTarget.value = ''; }} />
					{#if !inText}<Button variant="icon" icon="link" label="Add a photo by URL" pressed={open.photoUrl} onclick={() => reveal('photoUrl', 'field-photo-url')} />{/if}
				{/if}
				{#if kind === 'video' && data.mediaEnabled}
					<Button variant="icon" icon="video" label="Add a video" onclick={() => videoInput?.click()} />
					<input bind:this={videoInput} class="visually-hidden" tabindex="-1" type="file" accept="video/mp4,video/quicktime,video/webm" onchange={event => { void upload(event.currentTarget.files, 'video'); event.currentTarget.value = ''; }} />
				{/if}
				{#if kind === 'audio' && data.mediaEnabled}
					<Button variant="icon" icon="mic" label="Add audio" onclick={() => audioInput?.click()} />
					<input bind:this={audioInput} class="visually-hidden" tabindex="-1" type="file" accept="audio/mpeg,audio/mp4,audio/ogg,audio/wav,audio/webm,audio/flac" multiple onchange={event => { void upload(event.currentTarget.files, 'audio'); event.currentTarget.value = ''; }} />
				{/if}
				{#if kind === 'note'}<Button variant="icon" icon="reply" label="Reply to a URL" pressed={open.reply || !!replyTo} onclick={() => reveal('reply', 'field-reply')} />{/if}
				{#if isPlace}
					<Button variant="icon" icon="pin" label="Address and website" pressed={open.place} onclick={() => reveal('place', 'field-place')} />
					<Button variant="icon" icon="locate" label="Use current location" pressed={!!location} disabled={locating} onclick={locate} />
				{/if}
				{#if hasLocation}<Button variant="icon" icon="pin" label="Add location" pressed={open.location || !!location} onclick={() => reveal('location', 'field-location')} />{/if}
				<Button variant="icon" icon="hash" label="Add tags" pressed={open.tags || !!tags.length} onclick={() => reveal('tags', 'field-tags')} />
				<Button variant="icon" icon="sliders" label="Slug, date and format" pressed={open.options} {...postOptions?.trigger} />
				{#if draft}<Button variant="icon" icon="history" label="Version history" pressed={showHistory} onclick={() => { showHistory = !showHistory; }} />{/if}
				{#snippet end()}
				{#if data.syndication.length && kind !== 'like' && kind !== 'repost'}
					<CheckboxGroup layout="row" label="Also post to" name="syndicate-to" bind:value={syndicateTo}>
						{#each data.syndication as destination (destination.uid)}
							<ToggleChip value={destination.uid} title="Also post to {destination.name}">{destination.name}</ToggleChip>
						{/each}
					</CheckboxGroup>
					{#if networks.length}<Button variant="quiet" size="sm" pressed={open.copies || !!copies} onclick={customize}>Customize</Button>{/if}
				{/if}
				{#if hasContent && !(copies && networks.length)}<WritingCount text={content} limit={kind === 'article' ? 0 : limit} />{/if}
				{/snippet}
			</ComposerToolbar>
		</form>
		<p class="hint footer" data-sveltekit-reload>
			<a href={bookmarklet} title="Drag to your bookmarks bar to bookmark the page you are reading">Bookmarklet</a>
		</p>
	{/if}
</Page>

<style>
	:global(.compose-page) { max-width: 40rem; }
	[hidden] { display: none !important; }
	a { color: inherit; text-decoration-thickness: from-font; text-underline-offset: var(--underline-offset); }



	.composer { display: flex; flex-direction: column; gap: var(--space-2); }
	input, select, textarea { font: inherit; color: var(--text-primary); }
	input::placeholder, textarea::placeholder { color: var(--text-muted); opacity: 1; }
	.title, .subtitle, .body, .target input { width: 100%; box-sizing: border-box; padding: 0; border: 0; background: transparent; outline: none; }
	.title { font-size: var(--fs-2xl); font-weight: var(--fw-semibold); line-height: var(--lh-tight); letter-spacing: var(--tracking-tight); }
	.title.small { font-size: var(--fs-lg); }
	.subtitle { color: var(--text-secondary); font-size: var(--fs-lg); }
	.body { min-height: 6rem; resize: none; font-size: var(--fs-lg); line-height: var(--lh-normal); field-sizing: content; }
	.rich { margin: var(--space-1) 0; }
	.target { display: flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-3); border: 1px solid var(--border); border-radius: 999px; color: var(--text-muted); }
	.target:focus-within { border-color: var(--border-strong); color: var(--text-primary); }
	.target input { font-size: var(--fs-sm); }
	.grow { flex: 1; }
	.row { display: flex; align-items: center; gap: var(--space-2); }
	.grid { display: grid; gap: var(--space-2) var(--space-3); }
	.grid.two { grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); }
	.grid.three { grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); }
	.mini { display: flex; flex-direction: column; gap: var(--space-1); color: var(--text-muted); font-size: var(--fs-xs); }
	.mini input, .mini select { box-sizing: border-box; width: 100%; padding: 0.4rem 0.55rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--surface-sunken); font-size: var(--fs-sm); }
	.mini input:focus, .mini select:focus { border-color: var(--border-strong); outline: none; }
	.leg { position: relative; margin: 0; padding: var(--space-3); border: 1px solid var(--border); border-radius: var(--radius-sm); display: flex; flex-direction: column; gap: var(--space-2); }
	.remove-leg { position: absolute; top: var(--space-1); right: var(--space-1); }
	.add { align-self: flex-start; }
	.panel.place { display: flex; flex-direction: column; gap: var(--space-2); }
	.body.quote { padding-left: var(--space-3); border-left: 2px solid var(--border-strong); font-style: italic; }
	.link { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
	.attachments li.wide { grid-column: 1 / -1; padding: var(--space-2) var(--space-6) var(--space-2) var(--space-2); }
	.attachments audio { width: 100%; }

	.segmented { display: flex; flex-wrap: wrap; gap: var(--space-2); margin: 0; padding: 0; border: 0; }
	.segmented label { position: relative; cursor: pointer; }
	.segmented input, .stars input { position: absolute; opacity: 0; pointer-events: none; }
	.segmented span { display: inline-block; padding: var(--space-1) var(--space-3); border: 1px solid var(--border); border-radius: 999px; color: var(--text-secondary); font-size: var(--fs-sm); }
	.segmented input:checked + span { border-color: var(--text-primary); background: var(--text-primary); color: var(--bg-primary); }
	.segmented input:focus-visible + span { outline: 2px solid var(--text-primary); outline-offset: 2px; }
	.stars { display: flex; gap: var(--space-1); margin: 0; padding: 0; border: 0; }
	.stars label { color: var(--text-muted); cursor: pointer; }
	.stars label.on { color: var(--text-primary); }
	.stars label.on :global(svg) { fill: currentColor; }
	.stars label:focus-within { outline: 2px solid var(--text-primary); outline-offset: 2px; border-radius: var(--radius-sm); }

	.attachments { display: grid; grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr)); gap: var(--space-2); margin: var(--space-1) 0; padding: 0; list-style: none; }
	.attachments li { position: relative; display: flex; flex-direction: column; overflow: hidden; border-radius: var(--radius-sm); background: var(--surface-sunken); }
	.attachments img, .attachments video { width: 100%; aspect-ratio: 1; object-fit: cover; display: block; }
	.alt { box-sizing: border-box; width: 100%; padding: var(--space-1) var(--space-2); border: 0; border-top: 1px solid var(--border-subtle); background: transparent; font-size: var(--fs-xs); outline: none; }
	.crop, .remove { position: absolute; top: var(--space-1); right: var(--space-1); display: flex; padding: var(--space-1); border: 0; border-radius: 999px; background: rgb(0 0 0 / 0.6); color: white; cursor: pointer; }
	.crop { right: auto; left: var(--space-1); }

	.hint { margin: var(--space-1) 0; color: var(--text-muted); font-size: var(--fs-sm); line-height: var(--lh-normal); }
	.footer { margin-top: var(--space-4); font-size: var(--fs-xs); }
</style>
