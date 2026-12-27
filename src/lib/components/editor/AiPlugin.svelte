<script lang="ts">
	import { onMount } from 'svelte';
	import { COMMAND_PRIORITY_HIGH, CONTROLLED_TEXT_INSERTION_COMMAND, INSERT_LINE_BREAK_COMMAND, INSERT_PARAGRAPH_COMMAND, PASTE_COMMAND, mergeRegister } from 'lexical';
	import { getEditor } from 'svelte-lexical';
	import { $carriedOnRuns as carriedOnRuns, $stepOutOfAi as stepOutOfAi, $typeIntoAi as typeIntoAi } from './ai-node';

	/**
	 * Keeps typing out of words marked as an AI's: before anything is typed, composed, corrected or
	 * pasted in a run, or a new line is started in it, the run parts at the caret, so what arrives
	 * is the writer's own.
	 */
	const editor = getEditor();
	const before = (event: Event) => {
		const input = event as InputEvent;
		if (event.type === 'compositionstart') return editor.update(() => { stepOutOfAi(); }, { discrete: true });
		// A new line parts the run where the editor makes it, below.
		if (input.isComposing || !input.inputType?.startsWith('insert') || input.inputType === 'insertParagraph' || input.inputType === 'insertLineBreak') return;
		// Words are set down here: the editor would place them by where the caret was before the run parted.
		const replaces = input.inputType === 'insertReplacementText';
		const typed = input.inputType === 'insertText' || replaces ? input.data ?? input.dataTransfer?.getData('text/plain') : null;
		let done = false;
		editor.update(() => { done = typed ? typeIntoAi(typed, input.getTargetRanges()[0]) : (stepOutOfAi(), false); }, { discrete: true });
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
	// One maker's mark for a passage, however many paragraphs it runs over (app.css).
	const passages = () => {
		const carried = editor.getEditorState().read(carriedOnRuns);
		const shown = new Set<Element | null>([...carried].map(key => editor.getElementByKey(key)));
		for (const run of editor.getRootElement()?.querySelectorAll('ai') ?? []) run.toggleAttribute('data-carries-on', shown.has(run));
	};
	onMount(passages);
	onMount(() => mergeRegister(
		editor.registerUpdateListener(passages),
		// Ahead of the editor's own handling, which may leave a plain keystroke to the browser.
		editor.registerRootListener((root, previous) => {
			for (const name of ['beforeinput', 'compositionstart']) {
				previous?.removeEventListener(name, before, true);
				root?.addEventListener(name, before, true);
			}
		}),
		...[CONTROLLED_TEXT_INSERTION_COMMAND, INSERT_PARAGRAPH_COMMAND, INSERT_LINE_BREAK_COMMAND, PASTE_COMMAND].map(command =>
			editor.registerCommand<unknown>(command, () => { stepOutOfAi(); return false; }, COMMAND_PRIORITY_HIGH))
	));
</script>
