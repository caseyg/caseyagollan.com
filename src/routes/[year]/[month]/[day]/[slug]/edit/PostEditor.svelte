<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { browser } from '$app/environment';
	import { autosaver, dropLocalDraft, editorKey, readLocalDraft, writeLocalDraft } from '$lib/local-draft';
	import type { IconName } from '$lib/components/ui/Icon.svelte';
	import { COMPOSER_KINDS, type ComposerFields, type ComposerKind } from '$lib/composer-kinds';
	import { convertFields } from '$lib/post-type-change';
	import { formEntries, postEntries } from '$lib/post-form';
	import PostTypeMenu from '$lib/components/composer/PostTypeMenu.svelte';
	import { POST_TYPE_PLURALS } from '$lib/posts-types';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import HillMenu from '$lib/components/composer/HillMenu.svelte';
	import ComposerMore, { type ComposerLink } from '$lib/components/composer/ComposerMore.svelte';
	import { contentDraftKey } from '$lib/draft-hill';
	import Button from '$lib/components/ui/Button.svelte';
	import ComposerToolbar from '$lib/components/composer/ComposerToolbar.svelte';
	import UploadProgress from '$lib/components/composer/UploadProgress.svelte';
	import WritingCount from '$lib/components/composer/WritingCount.svelte';
	import PostOptions from '$lib/components/composer/PostOptions.svelte';
	import FrontmatterProperties from '$lib/components/editor/FrontmatterProperties.svelte';
	import MarkdownSource from '$lib/components/editor/MarkdownSource.svelte';
	import { mediaUpload } from '$lib/inline-image';
	import { Uploads } from '$lib/uploads.svelte';
	import { postAction } from '$lib/post-action';
	import VideoTrimmer from '$lib/components/editor/VideoTrimmer.svelte';
	import { replaceVideo } from '$lib/video-trim';
	import AttachedPhotos from '$lib/components/editor/AttachedPhotos.svelte';
	import { Notice } from '$lib/components/ui';
	import ComposerHistory from '$lib/components/composer/ComposerHistory.svelte';
	import { VERSION_HISTORY, historyShown, historyValue, type PostVersion } from '$lib/post-history';
	import type { EditorFields, EditorSource } from '$lib/server/publishing/post-editor';

	interface Props {
		/** `pull` is set when the post is read from a pull request's branch in the content repository. */
		editor: Omit<EditorSource, 'properties'> & {
			github?: string; pull?: { number: number; title: string; url: string };
			/** The post's type and its properties as the composer's form holds them, when its type can be changed here. */
			retype?: { kind: ComposerKind; fields: ComposerFields };
		};
		csrf: string;
		/** The result of a failed or successful save. */
		form?: { message?: string; saved?: boolean; fields?: EditorFields } | null;
		/** The post's own address, such as /2026/11/14/slug/. */
		base: string;
		/** Set when the last save moved the post here from another slug. */
		moved?: boolean;
		/** Set when the post was just restored after being deleted. */
		restored?: boolean;
		/** The pull request the last Publish merged. */
		merged?: number;
		/** Set when the post-type menu just changed the post's type. */
		retyped?: boolean;
		/** The draft was put on its tags' outlines or taken off them. */
		onoutline?: () => void;
	}
	let { editor, csrf, form, base, moved = false, merged, retyped = false, restored = false, onoutline }: Props = $props();
	// A stored draft, or any post still on a pull request, is published from here.
	const unpublished = $derived(editor.fields.status === 'draft' || !!editor.pull);
	const savedSlug = $derived(decodeURIComponent(base.split('/')[4] ?? ''));

	// Content folders, named and drawn as in the composer's post-type menu.
	const KINDS: Record<string, [string, IconName]> = {
		...Object.fromEntries(Object.entries(COMPOSER_KINDS).map(([kind, details]) => [POST_TYPE_PLURALS[kind], [details.label.toLowerCase(), details.icon]])),
		media: ['post', 'image']
	};
	// What is written here is kept in this browser as it is typed (src/lib/local-draft.ts), good only for the revision it was started from.
	const localKey = untrack(() => editorKey(base, editor.pull?.number));
	const kept = untrack(() => (browser && !form?.fields ? readLocalDraft<EditorFields>(localKey, editor.revision) : undefined));
	// A failed save keeps what was typed; otherwise show what was kept here, or the stored post.
	const initial = untrack(() => form?.fields ?? kept?.fields ?? editor.fields);
	const [kindLabel, kindIcon] = $derived<[string, IconName]>((editor.path ? KINDS[editor.path.split('/')[0]] : undefined) ?? ['post', 'note']);
	const reaction = $derived(!!initial.properties && ('like-of' in initial.properties || 'repost-of' in initial.properties));
	// Native saves reload the page, so these start from the stored post each time.
	let name = $state(untrack(() => initial.name ?? ''));
	let content = $state(untrack(() => initial.content));
	let format = $state(untrack(() => initial.format));
	let status = $state<'published' | 'draft'>(untrack(() => initial.status));
	let properties = $state<Record<string, string[]>>(untrack(() => structuredClone(initial.properties ?? {})));
	// Photos are shown as on the post; only their alt text is edited here.
	let photos = $state(untrack(() => editor.photos.map((photo, index) => ({ ...photo, alt: initial.photoAlts?.[index] ?? photo.alt }))));
	let slug = $state(untrack(() => initial.slug ?? decodeURIComponent(base.split('/')[4] ?? '')));
	let showOptions = $state(false);
	let postOptions = $state<PostOptions>();
	// The textarea stays the form field; the rich editor is a view over it, loaded in the browser only.
	const attribution = $derived(properties['ai-attribution']?.[0] ?? '');
	function setAttribution(next?: string) {
		const { 'ai-attribution': _, ...rest } = properties;
		properties = next ? { ...rest, 'ai-attribution': [next] } : rest;
	}
	let Editor = $state<typeof import('$lib/components/MarkdownEditor.svelte').default>();
	let source = $state(false);
	const rich = $derived(!!Editor && format === 'markdown' && !source);
	// An article's main image is one of the pictures in its text, kept as its `featured` property.
	const picksMain = $derived(kindLabel === 'article' && !editor.readOnly.some(row => row.key === 'featured'));
	let saving = $state(false);
	// The stored version this page builds on. A save made here moves it on without the page being loaded again.
	let revision = $state(untrack(() => editor.revision));
	// What the last save made here said, in place of what the page was loaded with.
	let answer = $state<{ message?: string; saved?: boolean }>();
	const note = $derived(answer ?? form);
	let savedHere = $state(false);
	// Pictures dropped on the text, pasted into it or chosen with the image button go in where the cursor is.
	const uploads = new Uploads();
	const send = untrack(() => mediaUpload(csrf, fetch, uploads.watch));
	let placing = $state(0);
	let uploadError = $state('');
	let richEditor = $state<{ insertFiles: (files: File[]) => void; replace: (markdown: string) => void }>();
	let sourceField = $state<{ insertFiles: (files: File[]) => unknown; replace: (text: string, move: (offset: number) => number) => void }>();
	// The post's versions, scrubbed behind the history button; an earlier one is drawn in place of the editor.
	let showHistory = $state(false);
	let viewingOld = $state(false);
	/** Puts an earlier version's title and words back in the form, to be saved as the next. */
	function restoreVersion(version: PostVersion) {
		if (version.title !== undefined) name = version.title;
		if (version.format) format = version.format;
		content = version.content;
		if (rich && richEditor) richEditor.replace(version.content);
		else sourceField?.replace(version.content, () => 0);
	}
	let trimmer = $state<VideoTrimmer>();
	function trimmed(from: string, to: string, later: number, length: number) {
		const text = replaceVideo(content, from, to, later, length);
		content = text;
		if (rich && richEditor) richEditor.replace(text);
		else sourceField?.replace(text, () => 0);
	}
	const postType = $derived(editor.path ? Object.entries(POST_TYPE_PLURALS).find(([, plural]) => plural === editor.path!.split('/')[0])?.[0] : undefined);
	let imageInput: HTMLInputElement | undefined = $state();
	function addPictures(files: FileList | null) {
		if (!files?.length) return;
		if (rich) richEditor?.insertFiles(Array.from(files)); else void sourceField?.insertFiles(Array.from(files));
	}
	// Behind the bar's ⋯: the file on GitHub and the syndicate page.
	const links = $derived<ComposerLink[]>([
		...(editor.github ? [{ label: 'Open on GitHub', icon: 'github' as const, href: editor.github, external: true }] : []),
		...(!reaction && !editor.pull ? [{ label: 'Syndicate', icon: 'share' as const, href: `${base}syndicate/` }] : [])
	]);
	// What the delete question calls the draft: its title, else how it begins.
	const draftTitle = $derived.by(() => {
		const words = (name || content).replace(/\s+/g, ' ').trim();
		return words.length > 80 ? `${words.slice(0, 79)}…` : words || 'Untitled';
	});
	// Disabling the buttons on submit drops the clicked button's name and value, so carry it in a hidden field.
	let intent = $state('');
	/** What changing the post to another type would lose or put elsewhere, going by the form as it stands. */
	function typeNotes(to: ComposerKind): string[] {
		if (!editor.retype) return [];
		const { name: _name, content: _content, ...stored } = editor.retype.fields;
		const notes = convertFields(editor.retype.kind, to, { ...stored, ...(name.trim() ? { name } : {}), ...(content.trim() ? { content } : {}), format }).notes;
		// Copies already on other sites are never sent again or changed by an edit here.
		return properties.syndication?.length ? [...notes, 'Its copies on other sites stay as they are.'] : notes;
	}

	/** Posts the form as it stands with the new type; the page that answers is the editor for the changed post. */
	// Unpublish saves what is in the form, as a draft.
	const unpublish = () => postEntries([...formEntries('editor').filter(([key]) => key !== 'intent'), ['intent', 'unpublish']]);
	const retype = (to: ComposerKind) => postEntries([...formEntries('editor').filter(([key]) => key !== 'intent'), ['intent', 'retype'], ['to', to]]);

	const snapshot = (): EditorFields => ({ name, content, format, status, properties: $state.snapshot(properties), photoAlts: photos.map(photo => photo.alt), slug });
	// The post as it opened from the server; back at that, there is nothing to keep.
	let pristine = '';
	let watching = false;
	const keep = autosaver(() => {
		const now = snapshot();
		if (JSON.stringify(now) === pristine) dropLocalDraft(localKey);
		else writeLocalDraft(localKey, now, { base: revision });
	});
	$effect(() => {
		JSON.stringify(snapshot());
		if (watching) keep.touch();
	});

	/**
	 * Save, and Save draft, without leaving the page: the cursor and the scroll stay where they are,
	 * and the answer's version is what the next save builds on. Publish, Unpublish and a save that
	 * moves the post answer with another page, as before.
	 */
	async function save(pressed: string) {
		keep.cancel();
		const entries: [string, string][] = [...formEntries('editor').filter(([key]) => key !== 'intent'), ...(pressed ? [['intent', pressed] as [string, string]] : [])];
		const sent = JSON.stringify(snapshot());
		intent = pressed;
		saving = true;
		uploadError = '';
		const result = await postAction<{ saved?: boolean | string; revision?: string; message?: string }, { message?: string }>(entries);
		if (result.type === 'redirect') { dropLocalDraft(localKey); window.location.assign(result.location); return; }
		saving = false;
		intent = '';
		if (result.type !== 'success') {
			answer = { message: (result.type === 'failure' && result.data?.message) || 'The post could not be saved. What you wrote is kept in this browser; try again.' };
			keep.touch();
			return;
		}
		answer = { saved: true, message: result.data?.message };
		savedHere = !!result.data?.saved;
		if (result.data?.revision) revision = result.data.revision;
		pristine = sent;
		// Written while the save was on its way: kept here against the version just saved.
		if (JSON.stringify(snapshot()) !== sent) writeLocalDraft(localKey, snapshot(), { base: revision }); else dropLocalDraft(localKey);
	}

	function submit(event: SubmitEvent) {
		const pressed = (event.submitter as HTMLButtonElement | null)?.value ?? '';
		if (pressed === 'save' || pressed === '') { event.preventDefault(); if (!saving) void save(pressed); return; }
		keep.flush();
		intent = pressed;
		saving = true;
	}

	onMount(() => {
		void tick().then(() => {
			if (!kept && !form?.fields) pristine = JSON.stringify(snapshot());
			watching = true;
			// What a failed save handed back has not been saved anywhere.
			if (form?.fields && !form.saved) keep.touch();
		});
		void Promise.all([import('$lib/components/MarkdownEditor.svelte'), import('$lib/markdown-editor')]).then(([module, markdown]) => {
			// Markdown the rich editor can't hold as written opens as source.
			source = format === 'markdown' && !!content && !markdown.roundTrips(content);
			Editor = module.default;
		}).catch(() => { /* The Markdown textarea remains usable. */ });
	});
</script>

<svelte:window onpagehide={keep.flush} onkeydown={event => { if (event.key === 's' && (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) { event.preventDefault(); if (!saving && placing === 0) void save(unpublished ? 'save' : ''); } }} />
<svelte:document onvisibilitychange={() => { if (document.hidden) keep.flush(); }} />

<svelte:head><title>Edit {kindLabel} — Casey Gollan</title></svelte:head>

<ComposerBar close={{ href: editor.pull ? '/posts/edit/' : base, label: editor.pull ? 'Back to drafts' : 'Back to the post' }} title={editor.retype ? undefined : `Edit ${kindLabel}`} icon={kindIcon}>
	{#if editor.retype}<PostTypeMenu kind={editor.retype.kind} verb="Edit" notes={typeNotes} onchange={retype} />{/if}
	{#snippet tools()}
		{#if unpublished}<HillMenu currentKey={contentDraftKey(base)} fresh={savedHere || !!form?.saved} {onoutline} />{/if}
		<ComposerMore {links} draft={unpublished ? { title: draftTitle } : undefined} post={unpublished ? undefined : { title: draftTitle }} onunpublish={unpublished ? undefined : unpublish} remove={{ fields: { csrf, revision, intent: 'delete' } }} />
	{/snippet}
	{#snippet actions()}
		{#if unpublished}
			<Button type="submit" form="editor" name="intent" value="save" onmousedown={(event: MouseEvent) => event.preventDefault()} disabled={saving || placing > 0}>{saving && intent !== 'publish' ? 'Saving…' : 'Save draft'}</Button>
			<Button variant="primary" type="submit" form="editor" name="intent" value="publish" disabled={saving || placing > 0}>{saving && intent === 'publish' ? 'Publishing…' : 'Publish'}</Button>
		{:else}
			<Button variant="primary" type="submit" form="editor" onmousedown={(event: MouseEvent) => event.preventDefault()} disabled={saving || placing > 0}>{saving ? 'Saving…' : 'Save'}</Button>
		{/if}
	{/snippet}
</ComposerBar>
<UploadProgress uploads={uploads.list} />
{#if uploadError}<Notice tone="error">{uploadError}</Notice>{/if}
{#if note?.message}<Notice tone={note.saved ? 'info' : 'error'}>{note.message}</Notice>
{:else if merged}<Notice tone="info">Published. Pull request #{merged} was merged, and the public page appears after the site rebuilds, usually within a few minutes.</Notice>
{:else if editor.pull}<Notice tone="info">This draft is on <a href={editor.pull.url} target="_blank" rel="noopener noreferrer">pull request #{editor.pull.number}</a> in the content repository. Save draft commits to its branch. Publish also merges it.</Notice>
{:else if retyped}<Notice tone="info">Changed to {kindLabel === 'rsvp' ? 'RSVP' : kindLabel}.{#if !unpublished} The public page updates after the site rebuilds, usually within a few minutes.{/if}</Notice>
{:else if restored}<Notice tone="info">Restored. The public page returns after the site rebuilds, usually within a few minutes.</Notice>
{:else if moved}<Notice tone="info">Saved at this new address. The old one redirects here once the site rebuilds, usually within a few minutes.</Notice>{/if}
<form id="editor" class="composer" method="POST" onsubmit={submit}>
	{#if intent}<input type="hidden" name="intent" value={intent} />{/if}
	<input type="hidden" name="csrf" value={csrf} />
	<input type="hidden" name="revision" value={revision} />
	{#if !reaction}
		<input class="title" hidden={viewingOld} class:small={!name && kindLabel !== 'article'} name="name" bind:value={name} placeholder={kindLabel === 'article' ? 'Title' : 'Title (optional)'} aria-label="Title" autocomplete="off" />
	{/if}
	<FrontmatterProperties bind:properties bind:status bind:slug {savedSlug} {photos} address={base.slice(0, base.lastIndexOf('/', base.length - 2) + 1)} suggestedSlug={name} readOnly={editor.readOnly} published={editor.published} updated={editor.updated} />
	<AttachedPhotos bind:photos />
	{#if editor.path}<ComposerHistory source={{ path: editor.path, pr: editor.pull?.number }} bind:open={showHistory} bind:viewing={viewingOld} onrestore={restoreVersion} />{/if}
	{#if rich && Editor}
		<div class="rich" hidden={viewingOld}><Editor bind:this={richEditor} bind:value={content} bind:attribution={() => attribution, setAttribution} label="Content" bare upload={reaction ? undefined : send} ontrim={reaction ? undefined : src => () => void trimmer?.trim(src)} bind:uploading={placing} onerror={message => { uploadError = message; }} bind:mainImage={() => (picksMain ? properties.featured?.[0] ?? '' : undefined), src => { if (src) properties.featured = [src]; else { const { featured: _, ...rest } = properties; properties = rest; } }} /></div>
	{/if}
	<VideoTrimmer bind:this={trimmer} {csrf} onreplace={trimmed} />
	<div hidden={rich || viewingOld}>
		<MarkdownSource bind:this={sourceField} links={format === 'markdown'} bind:value={content} label="Content" placeholder={reaction ? 'Add a comment (optional)' : 'Write something'} rows={reaction ? 3 : 8} mono={format !== 'text'} upload={reaction ? undefined : send} bind:uploading={placing} onerror={message => { uploadError = message; }} />
	</div>
	{#if editor.convertedFromHtml}<p class="hint">This post was stored as HTML. It opens as Markdown, and saving stores it as Markdown.</p>
	{:else if format === 'html'}<p class="hint">This post uses HTML that has no Markdown equivalent, so it stays HTML.</p>{/if}
	<PostOptions bind:this={postOptions} bind:open={showOptions} bind:format bind:source={() => (Editor ? source : undefined), next => { source = !!next; }} text={content}
			bind:attribution={() => attribution, setAttribution}
			bind:history={() => historyShown(postType, properties), next => { const value = historyValue(postType, !!next); const { [VERSION_HISTORY]: _, ...rest } = properties; properties = value ? { ...rest, [VERSION_HISTORY]: [value] } : rest; }} />
	<ComposerToolbar label="Post options">
		{#if !reaction}
			<Button variant="icon" icon="image" label="Add images or videos" onclick={() => imageInput?.click()} />
			<input bind:this={imageInput} class="visually-hidden" tabindex="-1" type="file" accept="image/jpeg,image/png,image/gif,image/webp,image/avif,video/mp4,video/quicktime,video/webm" multiple onchange={event => { addPictures(event.currentTarget.files); event.currentTarget.value = ''; }} />
		{/if}
		<Button variant="icon" icon="sliders" label="Format" pressed={showOptions} {...postOptions?.trigger} />
		{#if editor.path}<Button variant="icon" icon="history" label="Version history" pressed={showHistory} onclick={() => { showHistory = !showHistory; }} />{/if}
		{#snippet end()}<WritingCount text={content} />{/snippet}
	</ComposerToolbar>
</form>
<p class="hint footer">
	The date of a post stays fixed; a new slug keeps the old address as a redirect.
	Drafts leave the public site, but their source stays visible in the content repository{#if editor.github}, where you can <a href={editor.github} target="_blank" rel="noopener noreferrer">edit the file directly</a>{/if}.
</p>

<style>
	:global(.compose-page) { max-width: 40rem; }
	[hidden] { display: none !important; }
	a { color: inherit; text-decoration-thickness: from-font; text-underline-offset: var(--underline-offset); }
	.composer { display: flex; flex-direction: column; gap: var(--space-2); }
	input { font: inherit; color: var(--text-primary); }
	input::placeholder { color: var(--text-muted); opacity: 1; }
	.title { width: 100%; box-sizing: border-box; padding: 0; border: 0; background: transparent; outline: none; }
	.title { font-size: var(--fs-2xl); font-weight: var(--fw-semibold); line-height: var(--lh-tight); letter-spacing: var(--tracking-tight); }
	.title.small { font-size: var(--fs-lg); font-weight: var(--fw-regular); }
	.rich { margin: var(--space-1) 0; }
	.hint { margin: var(--space-1) 0; color: var(--text-muted); font-size: var(--fs-sm); line-height: var(--lh-normal); }
	.footer { margin-top: var(--space-4); font-size: var(--fs-xs); }
</style>
