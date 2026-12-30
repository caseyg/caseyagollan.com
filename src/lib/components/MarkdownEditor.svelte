<script lang="ts">
	import { Toolbar, ToolbarButton, ToolbarGroup, ToolbarSeparator } from '@ui-sdk/svelte/toolbar';
	import Icon, { type IconName } from '$lib/components/ui/Icon.svelte';
	import { onDestroy, untrack } from 'svelte';
	import { TOGGLE_LINK_COMMAND } from '@lexical/link';
	import { $getSelection as getSelection, $insertNodes as insertNodes, $setSelection as setSelection, type BaseSelection } from 'lexical';
	import { $createFigureNode as createFigureNode } from '$lib/components/editor/figure-node';
	import FigurePlugin from '$lib/components/editor/FigurePlugin.svelte';
	import EmbedPlugin from '$lib/components/editor/EmbedPlugin.svelte';
	import ImagePlugin from '$lib/components/editor/ImagePlugin.svelte';
	import type { Upload } from '$lib/inline-image';
	import MarkdownPastePlugin from '$lib/components/editor/MarkdownPastePlugin.svelte';
	import AiPlugin from '$lib/components/editor/AiPlugin.svelte';
	import PasteAuthorPlugin from '$lib/components/editor/PasteAuthorPlugin.svelte';
	import { $selectedAi as selectedAi, $setAi as setAi } from '$lib/components/editor/ai-node';
	import { AI_MODELS, attributionWithMarks } from '$lib/authorship';
	import Popover from '$lib/components/ui/Popover.svelte';
	import Button from '$lib/components/ui/Button.svelte';
	import ModelField from '$lib/components/ModelField.svelte';
	import ContextMenu, { type ContextMenuItem } from '$lib/components/ui/ContextMenu.svelte';
	import QuotePlugin from '$lib/components/editor/QuotePlugin.svelte';
	import { $unquoteSelection as unquoteSelection } from '$lib/components/editor/quote-node';
	import { setMainImage } from '$lib/components/editor/main-image';
	import {
		Composer, ContentEditable, RichTextPlugin, HistoryPlugin, ListPlugin, LinkPlugin, HorizontalRulePlugin, MarkdownShortcutPlugin, OnChangePlugin,
		toggleBold, toggleItalic, toggleStrikethrough, formatParagraph, formatHeading, formatBulletList, formatNumberedList, formatQuote, formatCode, undo, redo,
		type EditorState, type LexicalEditor
	} from 'svelte-lexical';
	import { Arrivals } from '$lib/components/editor/arrivals';
	import type { Streaming } from './editor/StreamedWords.svelte';
	import type { Awaiting } from '$lib/components/editor/awaited-pictures';
	import { setTrim, type TrimVideo } from '$lib/components/editor/trim';
	import { setCrop } from '$lib/components/editor/crop';
	import PictureCropper from '$lib/components/editor/PictureCropper.svelte';
	import { exportMarkdown, importMarkdown, keepSpelling, nodes, transformersFor } from '$lib/markdown-editor';
	import { renderContentSync } from '$lib/utils/renderContent';
	import { Prose } from '$lib/components/ui';

	interface Props {
		/** Markdown source. Rewritten only after an edit, so untouched posts keep their exact source. */
		value: string;
		label: string;
		/** Borderless, for a full-page writing surface such as the composer. */
		bare?: boolean;
		/**
		 * The address of the post's main image, chosen from the pictures in the text by a right-click
		 * or a held finger. Empty for none; leave undefined where there is none to choose.
		 */
		mainImage?: string;
		/**
		 * The post's hand-written AI attribution, empty for none; leave undefined where there is none to
		 * write. Marking pasted words as an AI's changes it, unless told not to.
		 */
		attribution?: string;
		/**
		 * Sends a picture to the site's media. With it, pictures dropped on the text or pasted into it
		 * go in where they land, shown faded until the upload answers with the address.
		 */
		upload?: Upload;
		/** Takes dropped and pasted pictures instead, where the post holds its pictures outside its text (a photo post). */
		attach?: (files: File[]) => void;
		/** How many pictures are on their way. */
		uploading?: number;
		/** Lets a video in the text be trimmed, where the post around it can take the new one. */
		ontrim?: TrimVideo;
		/** Called with what went wrong with an upload, and with nothing when the next one starts. */
		onerror?: (message: string) => void;
		/** The pictures being made for this text from a video: each has its room held. */
		awaiting?: Awaiting;
		/** Words still being written that will come into this text, shown where they go. */
		streaming?: Streaming;
	}

	let { value = $bindable(''), label, bare = false, mainImage = $bindable(), attribution = $bindable(), upload, attach, uploading = $bindable(0), ontrim, onerror, awaiting, streaming }: Props = $props();

	let images: ImagePlugin | undefined = $state();
	/** Puts pictures into the text where the cursor is. */
	export function insertFiles(files: File[]) { images?.insertFiles(files); }
	/** Shows words that changed elsewhere (another device writing the same draft), the caret kept in the words it was in. */
	export function replace(markdown: string) {
		arrivals()?.replace(markdown, transformers);
	}
	let arriving: Arrivals | undefined;
	// Only a text that is being written from elsewhere needs what draws it.
	let StreamedWords = $state.raw<typeof import('./editor/StreamedWords.svelte').default>();
	$effect(() => { if (awaiting || streaming) void import('./editor/StreamedWords.svelte').then(module => { StreamedWords = module.default; }); });
	const arrivals = () => (arriving ??= composer && new Arrivals(composer.getEditor()));
	$effect(() => { arrivals()?.expect(awaiting); });

	let cropper: PictureCropper | undefined = $state();
	if (untrack(() => upload)) setCrop((src, put) => cropper?.crop(src, put));

	if (untrack(() => ontrim)) setTrim(src => ontrim?.(src));

	// Figures are drawn by the editor, outside this component's markup, so they read this from context.
	if (untrack(() => mainImage) !== undefined) setMainImage({ get src() { return mainImage ?? ''; }, set(src) { mainImage = src ?? ''; } });

	// Written back with the Markdown marks this post already uses.
	const transformers = transformersFor(untrack(() => value));
	// Blocks that aren't edited are written back exactly as the post has them.
	const keep = keepSpelling(untrack(() => value), transformers);
	const initialConfig = {
		namespace: 'post-content',
		theme: { text: { strikethrough: 'md-strikethrough' }, list: { nested: { listitem: 'md-nested' } } },
		nodes,
		onError: (error: Error) => { throw error; },
		editorState: () => importMarkdown(untrack(() => value), transformers)
	};

	let composer: { getEditor: () => LexicalEditor } | undefined = $state();
	const run = (action: (editor: LexicalEditor) => void) => { if (composer) action(composer.getEditor()); };
	function onChange(state: EditorState) {
		value = keep(exportMarkdown(state, transformers));
	}
	function link(editor: LexicalEditor) {
		const url = window.prompt('Link URL (leave empty to remove the link)', 'https://');
		if (url === null) return;
		editor.dispatchCommand(TOGGLE_LINK_COMMAND, /^(https?:\/\/|mailto:|\/)\S+$/.test(url.trim()) ? url.trim() : null);
	}

	function figure(editor: LexicalEditor) {
		const src = window.prompt('Image URL', 'https://')?.trim();
		if (!src || !/^(https?:\/\/|\/)\S+$/.test(src)) return;
		editor.update(() => insertNodes([createFigureNode({ src, alt: '', caption: '', align: 'full' }, null, 'image')]));
	}

	/** Quotes the selected blocks, or takes them out of a quote that holds several. */
	function quote(editor: LexicalEditor) {
		let unquoted = false;
		editor.update(() => { unquoted = unquoteSelection(); });
		if (!unquoted) formatQuote(editor, '');
	}

	// Who wrote the selected words: a menu of the AIs with a look of their own, any other AI, or the writer.
	const MINE = 'mine';
	const NAMED = 'named';
	let authorMenu = $state<ContextMenu>();
	let author = $state<string | null | undefined>();
	let selected: BaseSelection | null = null;
	const named = $derived(!!author && !AI_MODELS.some(model => model.name === author));
	const authors = $derived<ContextMenuItem[]>([
		...AI_MODELS.map(model => ({ value: model.name, label: model.name, checked: author === model.name })),
		// A model and version by name ("Claude Fable 5.2", "gpt-5"); it shows the name it has now.
		{ value: NAMED, label: named ? `${author}…` : 'A specific model…', checked: named },
		{ value: '', label: 'Another AI', checked: author === '' },
		{ value: MINE, label: 'My own words', group: 'mine', checked: author === null }
	]);
	function chooseAuthor(_editor: LexicalEditor, button?: HTMLElement) {
		const box = button?.getBoundingClientRect();
		if (!composer || !box) return;
		authorButton = button ?? null;
		// The menu takes the focus, so the selection is kept to come back to.
		composer.getEditor().read(() => { selected = getSelection()?.clone() ?? null; author = selectedAi(); });
		void authorMenu?.openAt({ x: box.left, y: box.bottom + 2 });
	}
	let naming = $state(false);
	let modelName = $state('');
	let authorButton = $state<HTMLElement | null>(null);
	function nameModel(event: SubmitEvent) {
		event.preventDefault();
		naming = false;
		if (modelName.trim()) setAuthor(modelName.trim());
		else run(editor => editor.focus());
	}
	function setAuthor(value: string) {
		if (value === NAMED) {
			// A small panel by the button, with the models the makers list offered as it is typed.
			modelName = named ? author ?? '' : '';
			naming = true;
			return;
		}
		run(editor => editor.update(() => {
			if (selected) setSelection(selected.clone());
			setAi(value === MINE ? null : value);
		}));
		run(editor => editor.focus());
	}

	/** A hand-written attribution takes in the words just marked. */
	function takeMark() {
		if (attribution) attribution = attributionWithMarks(attribution, renderContentSync(value, 'markdown'));
	}

	type Tool = { title: string; action: (editor: LexicalEditor, button?: HTMLElement) => void; icon?: IconName; text?: string; menu?: boolean };
	// Empty block type: the format buttons always apply, and Text resets.
	const groups: { label: string; tools: Tool[] }[] = [
		{ label: 'Text style', tools: [
			{ icon: 'bold', title: 'Bold', action: toggleBold },
			{ icon: 'italic', title: 'Italic', action: toggleItalic },
			{ icon: 'strikethrough', title: 'Strikethrough', action: toggleStrikethrough },
			{ icon: 'link', title: 'Add or remove a link', action: link },
			{ icon: 'sparkle', title: 'Who wrote this', action: chooseAuthor, menu: true }
		] },
		{ label: 'Block', tools: [
			{ text: '¶', title: 'Paragraph', action: formatParagraph },
			{ text: 'H2', title: 'Heading', action: editor => formatHeading(editor, '', 'h2') },
			{ text: 'H3', title: 'Subheading', action: editor => formatHeading(editor, '', 'h3') },
			{ icon: 'list', title: 'Bulleted list', action: editor => formatBulletList(editor, '') },
			{ icon: 'list-ordered', title: 'Numbered list', action: editor => formatNumberedList(editor, '') },
			{ icon: 'quote', title: 'Quote', action: quote },
			{ icon: 'code', title: 'Code block', action: editor => formatCode(editor, '') }
		] },
		{ label: 'Insert', tools: [{ icon: 'image', title: 'Add an image with a caption', action: figure }] },
		{ label: 'History', tools: [
			{ icon: 'undo', title: 'Undo', action: undo },
			{ icon: 'redo', title: 'Redo', action: redo }
		] }
	];
</script>

<div class="markdown-editor" class:bare>
	<Toolbar class="toolbar" aria-label="Formatting">
		{#each groups as group, i (group.label)}
			{#if i > 0}<ToolbarSeparator class="tool-separator {i === groups.length - 1 ? 'tool-separator--end' : ''}" />{/if}
			<ToolbarGroup class="tool-group" aria-label={group.label}>
				{#each group.tools as tool (tool.title)}
					<!-- Keep the selection in the editor while a tool is pressed. -->
					<ToolbarButton class="tool" title={tool.title} aria-label={tool.title} onmousedown={(event: MouseEvent) => event.preventDefault()} aria-haspopup={tool.menu ? 'menu' : undefined} onclick={(event: MouseEvent) => run(editor => tool.action(editor, event.currentTarget as HTMLElement))}>
						{#if tool.icon}<Icon name={tool.icon} size={16} />{:else}{tool.text}{/if}
					</ToolbarButton>
				{/each}
			</ToolbarGroup>
		{/each}
	</Toolbar>
	<ContextMenu bind:this={authorMenu} items={authors} onAction={setAuthor} />
	<Popover label="Model" anchor={authorButton} bind:open={naming}>
		<form class="name-model" onsubmit={nameModel}>
			<ModelField bind:value={modelName} hideLabel placeholder="Claude Fable 5.2" />
			<Button type="submit" size="sm">Set</Button>
		</form>
	</Popover>
	<Composer {initialConfig} bind:this={composer}>
		<Prose class="surface">
			<ContentEditable className="md-editable" ariaLabel={label} ariaMultiline={true} />
		</Prose>
		{#if streaming && StreamedWords}<StreamedWords {streaming} text={value} shape={awaiting?.shape} beside={awaiting?.beside} roomOf={at => arrivals()?.roomOf(at)} />{/if}
		<RichTextPlugin />
		<HistoryPlugin />
		<ListPlugin />
		<LinkPlugin />
		<HorizontalRulePlugin />
		<FigurePlugin />
		<EmbedPlugin />
		<QuotePlugin />
		<AiPlugin />
		<PasteAuthorPlugin stated={!!attribution} onmark={takeMark} />
		<ImagePlugin bind:this={images} {upload} {attach} bind:uploading {onerror} />
		<MarkdownPastePlugin {transformers} />
		<MarkdownShortcutPlugin {transformers} />
		<OnChangePlugin {onChange} ignoreSelectionChange ignoreHistoryMergeTagChange />
	</Composer>
	{#if upload}<PictureCropper bind:this={cropper} {upload} />{/if}
</div>

<style>
	/*
	 * A picture on its way (`Arrivals`): its room under the paragraph it illustrates, at its own
	 * shape, with a line for its caption. It is drawn on the paragraph and is no part of the text.
	 */
	.markdown-editor :global(.awaits-picture) {
		margin-bottom: 1.5em;
		padding-bottom: max(var(--space-2) + var(--fs-sm) * var(--lh-snug), var(--caption-height, 0px));
	}

	.markdown-editor :global(.awaits-picture::after) {
		content: '';
		display: block;
		aspect-ratio: var(--awaited-shape);
		margin-top: 1.5rem;
		border-radius: var(--radius-sm);
		background: var(--border);
		animation: awaits-picture 1.4s ease-in-out infinite alternate;
	}

	/*
	 * Beside its paragraph, where and as wide as the picture will be (`figure.align-right` in Prose):
	 * on a phone above the words. A caption in the narrow column runs to about three lines.
	 */
	.markdown-editor :global(.awaits-picture.beside) {
		margin-bottom: 1em;
		padding-bottom: 0;
	}

	.markdown-editor :global(.awaits-picture.beside::after) {
		content: none;
	}

	.markdown-editor :global(.awaits-picture.beside::before) {
		content: '';
		float: right;
		clear: right;
		width: min(45%, 24rem);
		aspect-ratio: var(--awaited-shape);
		margin: 0.35em 0 calc(1.25em + max(var(--space-2) + 3 * var(--fs-sm) * var(--lh-snug), var(--caption-height, 0px))) var(--space-6);
		background: var(--border);
		animation: awaits-picture 1.4s ease-in-out infinite alternate;
	}

	.markdown-editor :global(.awaits-picture.beside.narrow::before) {
		width: min(36%, 15rem);
	}

	@media (max-width: 640px) {
		.markdown-editor :global(.awaits-picture.beside::before) {
			display: block;
			float: none;
			width: auto;
			margin: 1.5em 0 calc(1.5em + max(var(--space-2) + 2 * var(--fs-sm) * var(--lh-snug), var(--caption-height, 0px)));
		}

		.markdown-editor :global(.awaits-picture.beside.narrow::before) {
			width: 60%;
		}
	}

	@keyframes -global-awaits-picture {
		from { opacity: 0.35; }
		to { opacity: 0.9; }
	}

	@media (prefers-reduced-motion: reduce) {
		.markdown-editor :global(.awaits-picture:is(::before, ::after)) { animation: none; opacity: 0.6; }
	}

	.markdown-editor {
		position: relative;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface-sunken);
		transition: border-color var(--duration) var(--ease);
	}

	.markdown-editor:hover,
	.markdown-editor:focus-within {
		border-color: var(--text-primary);
	}

	/*
	 * One line: on a narrow screen it scrolls sideways instead of wrapping. It stays in view while
	 * the page scrolls through a long post, under the composer's bar where there is one.
	 */
	.markdown-editor :global(.toolbar) {
		position: sticky;
		top: var(--composer-bar-height, 0px);
		z-index: 2;
		display: flex;
		align-items: center;
		gap: var(--space-1);
		padding: var(--space-1);
		overflow-x: auto;
		border-bottom: 1px solid var(--border);
		border-radius: var(--radius-sm) var(--radius-sm) 0 0;
		background: var(--surface-sunken);
		scrollbar-width: none;
	}

	.markdown-editor :global(.tool-group) {
		display: flex;
		gap: 1px;
	}

	/* History sits at the end of the row, apart from the formatting. */
	.markdown-editor :global(.tool-separator--end) {
		margin-left: auto;
		visibility: hidden;
	}

	.markdown-editor :global(.tool-separator) {
		flex: none;
		width: 1px;
		height: 1rem;
		background: var(--border);
	}

	.markdown-editor :global(.tool) {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 1.75rem;
		height: 1.75rem;
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--text-secondary);
		font: inherit;
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
		cursor: pointer;
	}

	.markdown-editor :global(.tool:hover) {
		background: var(--surface-2);
		color: var(--text-primary);
	}

	.markdown-editor :global(.md-editable) {
		min-height: 12rem;
		max-height: 70vh;
		overflow-y: auto;
		padding: 0.5rem 0.65rem;
		outline: 0;
		font-size: inherit;
	}

	/* Words still being heard follow the text, which then gives up the empty room at its end. */
	.markdown-editor:has(:global(.heard)) :global(.md-editable) {
		min-height: 0;
		padding-bottom: 0;
	}

	.markdown-editor:has(:global(.heard)) {
		min-height: 20rem;
	}

	/* The empty line a new paragraph would take the place of. */
	.markdown-editor:has(:global(.heard)) :global(.md-editable > p:last-child:has(> br:only-child)) {
		position: absolute;
	}

	/* A picture held over the text: the editor shows it will take it. */
	.markdown-editor :global(.md-dropping) {
		border-radius: var(--radius-sm);
		outline: 2px dashed var(--border-strong);
		outline-offset: var(--space-2);
	}

	.markdown-editor.bare {
		border: 0;
		background: transparent;
	}

	.bare :global(.toolbar) {
		border-bottom: 1px solid var(--border-subtle);
		border-radius: 0;
		padding: 0 0 var(--space-1);
		background: var(--bg-primary);
	}

	.bare :global(.md-editable) {
		min-height: 18rem;
		max-height: none;
		padding: var(--space-3) 0;
		line-height: var(--lh-relaxed);
	}

	.markdown-editor :global(.md-strikethrough) {
		text-decoration: line-through;
	}

	.markdown-editor :global(.md-nested) {
		list-style: none;
	}

	.name-model {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 16rem;
	}

	.name-model :global(.suggest-field) {
		flex: 1;
	}
</style>
