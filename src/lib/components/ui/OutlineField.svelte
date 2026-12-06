<script lang="ts">
	import { Textarea } from '@ui-sdk/svelte/textarea';
	import { change, dropPlace, indent, link, newline, pastedAddress, type OutlineEdit } from '$lib/outline-edit';

	interface Props {
		/** The list, as Markdown. */
		value?: string;
		/** Names the field for assistive technology. */
		label: string;
		/** Files dropped on the text or pasted into it. The cursor is already where they were let go. */
		onfiles?: (files: File[]) => void;
		[key: string]: unknown;
	}

	let { value = $bindable(''), label, onfiles, ...rest }: Props = $props();

	let holder: HTMLDivElement;
	let over = $state(false);
	const field = () => holder.querySelector('textarea') as HTMLTextAreaElement;

	/** Changes the text through `step`, as one change the field's own undo takes back. */
	export function edit(step: (edit: OutlineEdit) => OutlineEdit) {
		const control = field();
		const next = step({ value: control.value, start: control.selectionStart, end: control.selectionEnd });
		const { from, to, text } = change(control.value, next.value);
		control.focus();
		if (from !== to || text) {
			control.setSelectionRange(from, to);
			// execCommand is the only way to change a field and keep its undo history.
			if (!document.execCommand(text ? 'insertText' : 'delete', false, text) || control.value !== next.value) {
				control.value = next.value;
				control.dispatchEvent(new Event('input', { bubbles: true }));
			}
		}
		control.setSelectionRange(next.start, next.end);
	}

	export function focus() {
		field().focus();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
		if (event.key === 'Tab') {
			event.preventDefault();
			edit((state) => indent(state, event.shiftKey ? -1 : 1));
		} else if (event.key === 'Enter' && !event.shiftKey) {
			event.preventDefault();
			edit(newline);
		} else if (event.key === 'Escape') {
			// Tab is taken by the outline, so Escape is the keyboard's way out of the field.
			field().blur();
		}
	}

	const filesOf = (data: DataTransfer | null) => Array.from(data?.files ?? []);
	const carriesFiles = (data: DataTransfer | null) => !!data && Array.from(data.types).includes('Files');

	function onpaste(event: ClipboardEvent) {
		const files = filesOf(event.clipboardData);
		if (files.length && onfiles) {
			event.preventDefault();
			onfiles(files);
			return;
		}
		const control = field();
		const address = pastedAddress(event.clipboardData?.getData('text/plain') ?? '');
		// An address pasted over words links them.
		if (address && control.selectionStart !== control.selectionEnd && !/\s*\n/.test(control.value.slice(control.selectionStart, control.selectionEnd))) {
			event.preventDefault();
			edit((state) => link(state, address));
		}
	}

	/**
	 * The place in the text under a point of the window. A text field can't say, so a copy of it
	 * set in the same type is laid over it for a moment and asked instead.
	 */
	function offsetAt(x: number, y: number): number {
		const control = field();
		const style = getComputedStyle(control);
		const box = control.getBoundingClientRect();
		const copy = document.createElement('div');
		for (const name of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant', 'fontKerning', 'fontFeatureSettings', 'letterSpacing', 'wordSpacing', 'lineHeight', 'textIndent', 'textTransform', 'tabSize', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'boxSizing', 'direction'] as const) {
			copy.style[name] = style[name];
		}
		Object.assign(copy.style, { position: 'fixed', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`, margin: '0', overflow: 'hidden', borderStyle: 'solid', borderColor: 'transparent', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', opacity: '0', zIndex: '2147483647' });
		copy.textContent = `${control.value}\n`;
		document.body.appendChild(copy);
		copy.scrollTop = control.scrollTop;
		let offset = control.value.length;
		const position = document.caretPositionFromPoint?.(x, y);
		const range = position ? null : (document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null }).caretRangeFromPoint?.(x, y);
		const node = position?.offsetNode ?? range?.startContainer;
		if (node && node === copy.firstChild) offset = position?.offset ?? range!.startOffset;
		else if (node === copy && (position?.offset ?? range?.startOffset) === 0) offset = 0;
		copy.remove();
		return dropPlace(control.value, offset);
	}

	function ondragover(event: DragEvent) {
		if (!onfiles || !carriesFiles(event.dataTransfer)) return;
		event.preventDefault();
		event.dataTransfer!.dropEffect = 'copy';
		over = true;
		// The cursor follows the pointer, showing where the picture will go.
		const at = offsetAt(event.clientX, event.clientY);
		const control = field();
		if (document.activeElement !== control) control.focus({ preventScroll: true });
		if (control.selectionStart !== at || control.selectionEnd !== at) control.setSelectionRange(at, at);
	}

	function ondrop(event: DragEvent) {
		over = false;
		if (!onfiles || !carriesFiles(event.dataTransfer)) return;
		event.preventDefault();
		const at = offsetAt(event.clientX, event.clientY);
		field().focus({ preventScroll: true });
		field().setSelectionRange(at, at);
		const files = filesOf(event.dataTransfer);
		if (files.length) onfiles(files);
	}
</script>

<!--
	A plain text field that is written in as an outline: Enter starts the next item at the same
	depth (and steps an empty one out), Tab and Shift+Tab move the selected lines in and out,
	Escape leaves the field. An address pasted over selected words links them. Files dragged over
	it move the cursor to the word under the pointer, so what is dropped lands where it was aimed.
-->
<div class="outline-field" class:over bind:this={holder}>
	<Textarea class="outline-field-control" bind:value autoResize aria-label={label} spellcheck="true" autocapitalize="off" {...rest} {onkeydown} {onpaste} {ondragover} {ondrop} ondragleave={() => (over = false)} />
</div>

<style>
	.outline-field {
		display: flex;
	}

	.outline-field :global(.outline-field-control) {
		box-sizing: border-box;
		width: 100%;
		min-height: 12rem;
		padding: var(--space-3);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface-sunken);
		color: var(--text-primary);
		font-family: var(--font-mono);
		font-size: var(--fs-sm);
		line-height: 1.6;
		tab-size: 2;
		resize: none;
	}

	.outline-field :global(.outline-field-control:focus-visible) {
		outline: none;
		border-color: var(--text-primary);
	}

	.over :global(.outline-field-control) {
		border-color: var(--text-primary);
		border-style: dashed;
	}
</style>
