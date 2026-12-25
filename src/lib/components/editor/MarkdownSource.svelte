<script lang="ts">
	import { tick } from 'svelte';
	import { carriesFiles, fieldOffsetAt, imageFiles, lineEnd, imageMarkdown, mediaFiles, insertBlock, pastedLink, settleMark, uploadFailure, uploadingMark, type Upload } from '$lib/inline-image';

	interface Props {
		/** The post's text as written: Markdown, HTML or plain text. */
		value: string;
		/** The form field's name. */
		name?: string;
		label: string;
		placeholder?: string;
		rows?: number;
		/** Source is set in the code face. */
		mono?: boolean;
		/** A taller field in a reading size, for an article. */
		long?: boolean;
		/**
		 * Sends a picture to the site's media. With it, pictures dropped on the text or pasted into it
		 * go in where they land, as a line that says so until the upload answers with the address.
		 */
		upload?: Upload;
		/** Takes dropped and pasted pictures instead, where the post holds its pictures outside its text (a photo post). */
		attach?: (files: File[]) => void;
		/** How many pictures are on their way. */
		uploading?: number;
		/** Called with what went wrong with an upload, and with nothing when the next one starts. */
		onerror?: (message: string) => void;
		/** An address pasted over selected words links them, as Markdown. Off where the text isn't Markdown. */
		links?: boolean;
	}

	let { value = $bindable(''), name = 'content', label, placeholder, rows = 4, mono = false, long = false, upload, attach, uploading = $bindable(0), onerror, links = true }: Props = $props();

	let field: HTMLTextAreaElement | undefined = $state();
	let over = $state(false);
	const takes = $derived(!!upload || !!attach);

	/** Writes the field through the browser, so the form hears of it as it does of typing. */
	function write(text: string, cursor?: number) {
		if (!field) { value = text; return; }
		const { selectionStart, selectionEnd } = field;
		field.value = text;
		if (cursor !== undefined) field.setSelectionRange(cursor, cursor);
		// What stood in for a picture changed length somewhere else: the cursor stays in its words.
		else field.setSelectionRange(Math.min(selectionStart, text.length), Math.min(selectionEnd, text.length));
		field.dispatchEvent(new Event('input', { bubbles: true }));
	}

	/**
	 * Shows words that changed elsewhere (another device writing the same draft), keeping the
	 * cursor and selection in the words they were in: `move` says where each old place went.
	 * No input event: nothing was typed here.
	 */
	export function replace(text: string, move: (offset: number) => number) {
		value = text;
		if (!field) return;
		const { selectionStart, selectionEnd, selectionDirection, scrollTop } = field;
		const focused = document.activeElement === field;
		field.value = text;
		if (focused) field.setSelectionRange(move(selectionStart), move(selectionEnd), selectionDirection ?? undefined);
		field.scrollTop = scrollTop;
	}

	/** Puts pictures and videos into the text at `at`, or at the cursor. Each shows as a line until its upload answers. */
	export async function insertFiles(files: File[], at?: number) {
		if (!files.length) return;
		if (attach || !upload) { attach?.(files); return; }
		onerror?.('');
		let place = at ?? field?.selectionStart ?? value.length;
		const waiting: { file: File; mark: string }[] = [];
		for (const file of files) {
			const mark = uploadingMark(file.name, value);
			const next = insertBlock(value, place, mark);
			value = next.text;
			place = next.cursor;
			waiting.push({ file, mark });
		}
		write(value, place);
		field?.focus({ preventScroll: true });
		uploading += waiting.length;
		await Promise.all(waiting.map(async ({ file, mark }) => {
			let image = '';
			try { image = imageMarkdown(await upload(file), file.name); }
			catch (cause) { onerror?.(uploadFailure(file, cause)); }
			finally { uploading--; }
			await tick();
			const before = field?.value ?? value;
			const cursor = field?.selectionStart ?? 0;
			const found = before.indexOf(mark);
			const after = settleMark(before, mark, image);
			// A cursor past the line moves with the words it is in.
			if (field && found >= 0 && cursor >= found + mark.length) write(after, cursor + after.length - before.length);
			else write(after);
		}));
	}

	function drop(event: DragEvent) {
		over = false;
		const files = (attach ? imageFiles : mediaFiles)(event.dataTransfer);
		if (!takes || !files.length) return;
		event.preventDefault();
		void insertFiles(files, field ? lineEnd(field.value, fieldOffsetAt(field, event.clientX, event.clientY)) : undefined);
	}

	function paste(event: ClipboardEvent) {
		const link = links && field ? pastedLink(event.clipboardData?.getData('text/plain') ?? '', field.value.slice(field.selectionStart, field.selectionEnd)) : null;
		if (link && field) {
			event.preventDefault();
			// Typed in by the browser where it can be, so undo takes the link back off.
			let typed = false;
			try { typed = document.execCommand('insertText', false, link); } catch { /* Written directly below. */ }
			if (!typed) { field.setRangeText(link, field.selectionStart, field.selectionEnd, 'end'); field.dispatchEvent(new Event('input', { bubbles: true })); }
			return;
		}
		const files = (attach ? imageFiles : mediaFiles)(event.clipboardData);
		// Copied words that come with a picture of themselves (a spreadsheet's cells) are pasted as words.
		if (!takes || !files.length || event.clipboardData?.getData('text/plain')) return;
		event.preventDefault();
		void insertFiles(files);
	}
</script>

<textarea
	bind:this={field}
	class="markdown-source"
	class:mono
	class:long
	class:over
	{name}
	bind:value
	{placeholder}
	aria-label={label}
	{rows}
	ondragover={event => { if (takes && carriesFiles(event.dataTransfer)) { event.preventDefault(); over = true; } }}
	ondragleave={() => { over = false; }}
	ondrop={drop}
	onpaste={paste}
></textarea>

<style>
	.markdown-source {
		width: 100%;
		box-sizing: border-box;
		min-height: 6rem;
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--text-primary);
		font: inherit;
		font-size: var(--fs-lg);
		line-height: var(--lh-normal);
		outline: none;
		resize: none;
		field-sizing: content;
	}

	.markdown-source::placeholder {
		color: var(--text-muted);
		opacity: 1;
	}

	.long {
		min-height: 18rem;
		font-size: var(--fs-md);
		line-height: var(--lh-relaxed);
	}

	.mono {
		font-family: var(--font-mono);
		font-size: var(--fs-base);
	}

	/* A picture held over the text: the field shows it will take it. */
	.over {
		outline: 2px dashed var(--border-strong);
		outline-offset: var(--space-2);
	}
</style>
