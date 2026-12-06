<script lang="ts">
	import { onMount } from 'svelte';
	import { COMMAND_PRIORITY_HIGH, CONTROLLED_TEXT_INSERTION_COMMAND, PASTE_COMMAND, mergeRegister } from 'lexical';
	import { getEditor } from 'svelte-lexical';
	import { $stepOutOfAi as stepOutOfAi, $typeIntoAi as typeIntoAi } from './ai-node';

	/**
	 * Keeps typing out of words marked as an AI's: before anything is typed, composed or pasted in
	 * the middle of a run, the run parts at the caret, so what arrives is the writer's own.
	 */
	const editor = getEditor();
	const before = (event: Event) => {
		const input = event as InputEvent;
		if (event.type === 'compositionstart') return editor.update(() => { stepOutOfAi(); }, { discrete: true });
		if (input.isComposing || !input.inputType?.startsWith('insert') || input.inputType === 'insertParagraph' || input.inputType === 'insertLineBreak') return;
		// A plain keystroke is set down here: the editor would place it by where the caret was before the run parted.
		const typed = input.inputType === 'insertText' && input.data ? input.data : null;
		let done = false;
		editor.update(() => { done = typed === null ? (stepOutOfAi(), false) : typeIntoAi(typed); }, { discrete: true });
		if (done) {
			event.preventDefault();
			event.stopImmediatePropagation();
		}
	};
	// The run the caret is in is drawn sharp (app.css blurs an AI's words until they are looked at).
	const caret = () => {
		const root = editor.getRootElement();
		if (!root) return;
		const at = getSelection()?.anchorNode;
		const element = at instanceof Element ? at : at?.parentElement;
		const run = element && root.contains(element) && document.activeElement === root ? element.closest('ai') : null;
		for (const shown of root.querySelectorAll('ai[data-shown]')) if (shown !== run) shown.removeAttribute('data-shown');
		run?.setAttribute('data-shown', '');
	};
	onMount(() => {
		document.addEventListener('selectionchange', caret);
		return () => document.removeEventListener('selectionchange', caret);
	});
	onMount(() => mergeRegister(
		// Ahead of the editor's own handling, which may leave a plain keystroke to the browser.
		editor.registerRootListener((root, previous) => {
			for (const name of ['beforeinput', 'compositionstart']) {
				previous?.removeEventListener(name, before, true);
				root?.addEventListener(name, before, true);
			}
		}),
		editor.registerCommand(CONTROLLED_TEXT_INSERTION_COMMAND, () => { stepOutOfAi(); return false; }, COMMAND_PRIORITY_HIGH),
		editor.registerCommand(PASTE_COMMAND, () => { stepOutOfAi(); return false; }, COMMAND_PRIORITY_HIGH)
	));
</script>
