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
	import PostOptions from '$lib/components/composer/PostOptions.svelte';
	import FrontmatterProperties from '$lib/components/editor/FrontmatterProperties.svelte';
	import AttachedPhotos from '$lib/components/editor/AttachedPhotos.svelte';
	import { Notice } from '$lib/components/ui';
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
	}
	let { editor, csrf, form, base, moved = false, merged, retyped = false, restored = false }: Props = $props();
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
	let showOptions = $state(untrack(() => initial.format !== 'markdown'));
	// The textarea stays the form field; the rich editor is a view over it, loaded in the browser only.
	let Editor = $state<typeof import('$lib/components/MarkdownEditor.svelte').default>();
	let source = $state(false);
	const rich = $derived(!!Editor && format === 'markdown' && !source);
	// An article's main image is one of the pictures in its text, kept as its `featured` property.
	const picksMain = $derived(kindLabel === 'article' && !editor.readOnly.some(row => row.key === 'featured'));
	let saving = $state(false);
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
		else writeLocalDraft(localKey, now, { base: editor.revision });
	});
	$effect(() => {
		JSON.stringify(snapshot());
		if (watching) keep.touch();
	});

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

<svelte:window onpagehide={keep.flush} />
<svelte:document onvisibilitychange={() => { if (document.hidden) keep.flush(); }} />

<svelte:head><title>Edit {kindLabel} — Casey Gollan</title></svelte:head>

<ComposerBar close={{ href: editor.pull ? '/new/' : base, label: editor.pull ? 'Back to the composer' : 'Back to the post' }} title={editor.retype ? undefined : `Edit ${kindLabel}`} icon={kindIcon}>
	{#if editor.retype}<PostTypeMenu kind={editor.retype.kind} verb="Edit" notes={typeNotes} onchange={retype} />{/if}
	{#snippet tools()}
		{#if unpublished}<HillMenu currentKey={contentDraftKey(base)} fresh={!!form?.saved} />{/if}
		<ComposerMore {links} draft={unpublished ? { title: draftTitle } : undefined} post={unpublished ? undefined : { title: draftTitle }} onunpublish={unpublished ? undefined : unpublish} remove={{ fields: { csrf, revision: editor.revision, intent: 'delete' } }} />
	{/snippet}
	{#snippet actions()}
		{#if unpublished}
			<Button type="submit" form="editor" name="intent" value="save" disabled={saving}>{saving && intent !== 'publish' ? 'Saving…' : 'Save draft'}</Button>
			<Button variant="primary" type="submit" form="editor" name="intent" value="publish" disabled={saving}>{saving && intent === 'publish' ? 'Publishing…' : 'Publish'}</Button>
		{:else}
			<Button variant="primary" type="submit" form="editor" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
		{/if}
	{/snippet}
</ComposerBar>
{#if form?.message}<Notice tone={form.saved ? 'info' : 'error'}>{form.message}</Notice>
{:else if merged}<Notice tone="info">Published. Pull request #{merged} was merged, and the public page appears after the site rebuilds, usually within a few minutes.</Notice>
{:else if editor.pull}<Notice tone="info">This draft is on <a href={editor.pull.url} target="_blank" rel="noopener noreferrer">pull request #{editor.pull.number}</a> in the content repository. Save draft commits to its branch. Publish also merges it.</Notice>
{:else if retyped}<Notice tone="info">Changed to {kindLabel === 'rsvp' ? 'RSVP' : kindLabel}.{#if !unpublished} The public page updates after the site rebuilds, usually within a few minutes.{/if}</Notice>
{:else if restored}<Notice tone="info">Restored. The public page returns after the site rebuilds, usually within a few minutes.</Notice>
{:else if moved}<Notice tone="info">Saved at this new address. The old one redirects here once the site rebuilds, usually within a few minutes.</Notice>{/if}
<form id="editor" class="composer" method="POST" onsubmit={event => { keep.flush(); intent = (event.submitter as HTMLButtonElement | null)?.value ?? ''; saving = true; }}>
	{#if intent}<input type="hidden" name="intent" value={intent} />{/if}
	<input type="hidden" name="csrf" value={csrf} />
	<input type="hidden" name="revision" value={editor.revision} />
	{#if !reaction}
		<input class="title" class:small={!name && kindLabel !== 'article'} name="name" bind:value={name} placeholder={kindLabel === 'article' ? 'Title' : 'Title (optional)'} aria-label="Title" autocomplete="off" />
	{/if}
	<FrontmatterProperties bind:properties bind:status bind:slug {savedSlug} address={base.slice(0, base.lastIndexOf('/', base.length - 2) + 1)} suggestedSlug={name} readOnly={editor.readOnly} published={editor.published} updated={editor.updated} />
	<AttachedPhotos bind:photos />
	{#if rich && Editor}
		<div class="rich"><Editor bind:value={content} label="Content" bare bind:mainImage={() => (picksMain ? properties.featured?.[0] ?? '' : undefined), src => { if (src) properties.featured = [src]; else { const { featured: _, ...rest } = properties; properties = rest; } }} /></div>
	{/if}
	<div hidden={rich}>
		<textarea class="body" class:mono={format !== 'text'} name="content" bind:value={content} placeholder={reaction ? 'Add a comment (optional)' : 'Write something'} aria-label="Content" rows={reaction ? 3 : 8}></textarea>
	</div>
	{#if editor.convertedFromHtml}<p class="hint">This post was stored as HTML. It opens as Markdown, and saving stores it as Markdown.</p>
	{:else if format === 'html'}<p class="hint">This post uses HTML that has no Markdown equivalent, so it stays HTML.</p>{/if}
	<div hidden={!showOptions}>
		<PostOptions bind:format bind:source={() => (Editor ? source : undefined), next => { source = !!next; }} marked={/<ai[\s>]/.test(content)}
			bind:attribution={() => properties['ai-attribution']?.[0] ?? '', next => { if (next) properties['ai-attribution'] = [next]; else { const { 'ai-attribution': _, ...rest } = properties; properties = rest; } }} />
	</div>
	<ComposerToolbar label="Post options">
		<Button variant="icon" icon="sliders" label="Format" pressed={showOptions} onclick={() => { showOptions = !showOptions; }} />
		{#snippet end()}<span class="count">{content.length || ''}</span>{/snippet}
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
	input, textarea { font: inherit; color: var(--text-primary); }
	input::placeholder, textarea::placeholder { color: var(--text-muted); opacity: 1; }
	.title, .body { width: 100%; box-sizing: border-box; padding: 0; border: 0; background: transparent; outline: none; }
	.title { font-size: var(--fs-2xl); font-weight: var(--fw-semibold); line-height: var(--lh-tight); letter-spacing: var(--tracking-tight); }
	.title.small { font-size: var(--fs-lg); font-weight: var(--fw-regular); }
	.body { min-height: 6rem; resize: none; font-size: var(--fs-lg); line-height: var(--lh-normal); field-sizing: content; }
	.body.mono { font-family: var(--font-mono); font-size: var(--fs-base); }
	.rich { margin: var(--space-1) 0; }
	.count { min-width: 2.5rem; color: var(--text-muted); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; text-align: right; }
	.hint { margin: var(--space-1) 0; color: var(--text-muted); font-size: var(--fs-sm); line-height: var(--lh-normal); }
	.footer { margin-top: var(--space-4); font-size: var(--fs-xs); }
</style>
