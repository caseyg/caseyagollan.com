import { describe, expect, test } from 'bun:test';
import { $createParagraphNode, $createRangeSelection, $createTextNode, $getRoot, $getSelection, $isRangeSelection, $setSelection, createEditor, type ElementNode, type RangeSelection } from 'lexical';
import { $caretAt, $carriedOnRuns, $isAiNode, $selectPlaces, $selectedAi, $selectedPlaces, $setAi, $stepOutOfAi, $toggleAi, $typeIntoAi } from '../src/lib/components/editor/ai-node';
import { $insertMarkdown, $pasteMarkdown, $replaceMarkdown, exportMarkdown, hasFormatting, importMarkdown, joinAiBlocks, joinEmphasisAroundLinks, keepSpelling, looksLikeMarkdown, nodes, roundTrips, transformersFor } from '../src/lib/markdown-editor';
import { renderContent } from '../src/lib/utils/renderContent';
import { $createUploadingFigureNode, $isFigureNode } from '../src/lib/components/editor/figure-node';
import { $embedOnEnter, $pasteEmbed } from '../src/lib/components/editor/embed-node';
import { $isQuoteBlockNode, $leaveQuoteOnEnter, $unquoteOnBackspace, $unquoteSelection } from '../src/lib/components/editor/quote-node';

function load(markdown: string) {
	const list = transformersFor(markdown);
	const editor = createEditor({ nodes, onError: error => { throw error; } });
	editor.update(() => importMarkdown(markdown, list), { discrete: true });
	return { editor, write: () => exportMarkdown(editor.getEditorState(), list) };
}

describe('quotes', () => {
	const prompt = [
		'> Based on the Wikipedia page, here\'s a system prompt:',
		'>',
		'> ---',
		'>',
		'> ## Writing Style Instructions',
		'>',
		'> **Be specific, not symbolic.** State facts directly.',
		'>',
		'> - Starting responses with praise ("Great question!")',
		'> - Em dashes where commas would work better',
		'>',
		'> > A quote inside the quote'
	].join('\n');

	test('a quote of several blocks is read as one quote holding them, and written back', () => {
		const { editor, write } = load(`Here's the prompt I got back:\n\n${prompt}\n\nI added this to Claude.`);
		editor.read(() => {
			const quote = $getRoot().getChildAtIndex(1) as ElementNode;
			expect($isQuoteBlockNode(quote)).toBe(true);
			expect(quote.getChildren().map(node => node.getType())).toEqual(['paragraph', 'horizontalrule', 'heading', 'paragraph', 'list', 'quote']);
		});
		expect(write()).toBe(`Here's the prompt I got back:\n\n${prompt}\n\nI added this to Claude.`);
	});

	test('paragraphs of a quote separated by "> " lines round-trip', () => {
		for (const markdown of ['> One.\n> \n> Two.', '> One.\n>\n> Two.\n\nAfter.', '> A single quote', '> A quote\n> over two lines', '> x\n\n> y']) {
			expect(roundTrips(markdown)).toBe(true);
		}
		expect(load('> One.\n> \n> Two.').write()).toBe('> One.\n>\n> Two.');
	});

	test('a one-paragraph quote stays a plain quote', () => {
		const { editor } = load('> Wikipedia stands as one of the most remarkable achievements.');
		editor.read(() => expect($getRoot().getFirstChild()?.getType()).toBe('quote'));
	});

	test('Enter on an empty last line leaves the quote', () => {
		const { editor, write } = load('> One.\n>\n> Two.');
		editor.update(() => {
			const quote = $getRoot().getFirstChild() as ElementNode;
			const empty = $createParagraphNode();
			quote.append(empty);
			empty.selectStart();
			expect($leaveQuoteOnEnter()).toBe(true);
			expect($getRoot().getChildren().map(node => node.getType())).toEqual(['quote-block', 'paragraph']);
		}, { discrete: true });
		expect(write().trim()).toBe('> One.\n>\n> Two.');
	});

	test('Backspace at the start of a quote unquotes its first line', () => {
		const { editor, write } = load('> One.\n>\n> Two.');
		editor.update(() => {
			(($getRoot().getFirstChild() as ElementNode).getFirstChild() as ElementNode).selectStart();
			expect($unquoteOnBackspace()).toBe(true);
		}, { discrete: true });
		expect(write()).toBe('One.\n\n> Two.');
	});

	test('the Quote button takes the blocks out of a quote', () => {
		const { editor, write } = load('Before.\n\n> One.\n>\n> Two.');
		editor.update(() => {
			(($getRoot().getChildAtIndex(1) as ElementNode).getLastChild() as ElementNode).selectEnd();
			expect($unquoteSelection()).toBe(true);
		}, { discrete: true });
		expect(write()).toBe('Before.\n\nOne.\n\nTwo.');
	});
});

describe('emphasis', () => {
	test('is written with the marks the post already uses', () => {
		for (const markdown of [
			"I mean, it's not _wrong_. But it is **melodramatic**!",
			'It is *not* wrong, and __bold__ too.',
			'A plain paragraph.'
		]) expect(load(markdown).write()).toBe(markdown);
	});

	test('italics around a link are written as one run', () => {
		for (const markdown of [
			'*The [recently acquired shelves](https://caseyagollan.com/library?view=shelves), with books grouped by year.*',
			'*A [saved Bluesky like](https://caseyagollan.com/2026/11/06/c1d5be8d), with its text kept.*',
			'*[A link](https://example.com/) starts it.*',
			'*It ends with [a link](https://example.com/)*',
			'Plain [link](https://example.com/) and *italic* apart.',
			'**Bold [link](https://example.com/) inside.**'
		]) expect(load(markdown).write()).toBe(markdown);
	});

	test('the join only touches emphasis split by a link', () => {
		expect(joinEmphasisAroundLinks('*The&#32;*[*link*](https://x.com/a)*, more.*')).toBe('*The [link](https://x.com/a), more.*');
		expect(joinEmphasisAroundLinks('[*link*](https://x.com/a)')).toBe('[*link*](https://x.com/a)');
		expect(joinEmphasisAroundLinks('a \\*[b](https://x.com/)\\* c')).toBe('a \\*[b](https://x.com/)\\* c');
	});
});

test('rules are written as ---', () => {
	expect(load('Above.\n\n---\n\nBelow.').write()).toBe('Above.\n\n---\n\nBelow.');
});

describe('a post’s own spelling', () => {
	// Two italics with `_`, one with `*`, a line ending in a space: the editor alone would write `_accompanied_`.
	const post = 'Volunteers whose shift is just _being available_. \n\nEven to _pay somebody_ might be awkward.\n\n\nThe only way to onboard is *accompanied*.';
	const edited = (markdown: string, edit: (blocks: ElementNode[]) => void) => {
		const { editor, write } = load(markdown);
		editor.update(() => edit($getRoot().getChildren() as ElementNode[]), { discrete: true });
		return keepSpelling(markdown)(write());
	};

	test('a post that mixes emphasis marks opens in the rich editor and is written back byte for byte', () => {
		expect(load(post).write()).toContain('_accompanied_');
		expect(roundTrips(post)).toBe(true);
		expect(edited(post, () => {})).toBe(post);
	});

	test('an edit rewrites its own paragraph and leaves the rest as written', () => {
		expect(edited(post, blocks => blocks[1].append($createTextNode(' Yes.')))).toBe(
			'Volunteers whose shift is just _being available_. \n\nEven to _pay somebody_ might be awkward. Yes.\n\nThe only way to onboard is *accompanied*.');
		expect(edited(post, blocks => blocks[2].append($createTextNode(' Yes.')))).toEndWith('The only way to onboard is _accompanied_. Yes.');
	});

	test('the same words spelled two ways come back in the post’s order', () => {
		const twice = '*Again.*\n\n_Again._\n\nAfter.';
		expect(edited(twice, blocks => blocks[2].append($createTextNode(' More.')))).toBe('*Again.*\n\n_Again._\n\nAfter. More.');
	});

	test('blank lines inside a code fence don’t split it', () => {
		const code = 'Before, *starred*.\n\n```\none\n\ntwo\n```\n\nAfter, _scored_ and _scored_.';
		expect(roundTrips(code)).toBe(true);
		expect(edited(code, () => {})).toBe(code);
	});

	test('Markdown the editor can’t hold still counts as rewritten', () => {
		expect(roundTrips('\\[ducks\\] 🍅')).toBe(false);
	});
});

describe('a table’s old address', () => {
	const address = 'https://caseyagollan.com/tables/2f1r36162t/';

	test('stays a link wherever it stands', () => {
		for (const markdown of [address, `See ${address} for more.`, `Reading list\n${address}`, 'https://caseyagollan.com/tables/']) {
			const editor = createEditor({ nodes });
			editor.update(() => importMarkdown(markdown), { discrete: true });
			editor.getEditorState().read(() => {
				expect($getRoot().getChildren().map(node => node.getType())).toEqual(['paragraph']);
			});
		}
	});
});

describe('pasting Markdown', () => {
	const clipboard = (types: Record<string, string>) => ({ getData: (type: string) => types[type] ?? '' }) as unknown as DataTransfer;
	function paste(into: string, types: Record<string, string>) {
		const { editor, write } = load(into);
		let taken = false;
		editor.update(() => { $getRoot().selectEnd(); taken = $pasteMarkdown(clipboard(types)); }, { discrete: true });
		const kinds = editor.getEditorState().read(() => $getRoot().getChildren().map(node => node.getType()));
		return { taken, kinds, markdown: write() };
	}

	test('a list pasted with blank lines between its items is one list', () => {
		const text = 'Question for #indieweb folks?\n\n\n* post mentions across sites\n\n* remove mentions from posts\n\n* adapt mentions to each site\n';
		const { taken, kinds, markdown } = paste('', { 'text/plain': text });
		expect(taken).toBe(true);
		expect(kinds).toEqual(['paragraph', 'list']);
		expect(markdown).toBe('Question for #indieweb folks?\n\n* post mentions across sites\n* remove mentions from posts\n* adapt mentions to each site');
	});

	test('headings, quotes, code, links and emphasis are read', () => {
		const text = '## A heading\n\nSome **bold**, *italic* and a [link](https://example.com).\n\n> A quote\n\n```js\nlet a = 1;\n```\n\n1. One\n2. Two';
		const { kinds, markdown } = paste('Before.', { 'text/plain': text });
		expect(kinds).toEqual(['paragraph', 'heading', 'paragraph', 'quote', 'code', 'list']);
		expect(markdown).toBe(`Before.\n\n${text}`);
	});

	test('one line of Markdown joins the line it is pasted into', () => {
		const { kinds, markdown } = paste('See', { 'text/plain': ' **this** [page](https://example.com)' });
		expect(kinds).toEqual(['paragraph']);
		expect(markdown).toBe('See **this** [page](https://example.com)');
	});

	test('plain wrappers around the text do not stop it; formatting of its own does', () => {
		const text = '- one\n- two';
		expect(paste('', { 'text/plain': text, 'text/html': '<meta charset="utf-8"><div><span>- one</span><br>- two</div>' }).taken).toBe(true);
		expect(paste('', { 'text/plain': text, 'text/html': '<ul><li>one</li><li>two</li></ul>' }).taken).toBe(false);
		expect(paste('', { 'text/plain': text, 'application/x-lexical-editor': '{}' }).taken).toBe(false);
		expect(hasFormatting('<b style="font-weight:normal;" id="docs-internal-guid-1"><p><span>- one</span></p></b>')).toBe(false);
	});

	test('text that is not Markdown is left to the editor', () => {
		for (const text of ['Just a sentence.', 'Two lines\nof plain text', '2 * 3 * 4 = 24', 'snake_case and other_names', 'a - b', '#indieweb', '5 stars *']) expect(looksLikeMarkdown(text)).toBe(false);
		expect(paste('', { 'text/plain': 'Just a sentence.' }).taken).toBe(false);
	});

	test('a paste into a code block stays as written', () => {
		const { editor } = load('```\nlet a;\n```');
		editor.update(() => {
			$getRoot().selectEnd();
			expect($pasteMarkdown(clipboard({ 'text/plain': '- one' }))).toBe(false);
			expect($insertMarkdown('')).toBe(false);
		}, { discrete: true });
	});
});

describe('a picture\'s placement', () => {
	const picture = () => $getRoot().getChildren().find($isFigureNode)!;

	test('a Markdown image placed beside the text becomes a figure, and goes back when it is full width again', () => {
		const { editor, write } = load('Before.\n\n![A cart](https://files.example/cart.png)\n\nAfter.');
		editor.update(() => { picture().setFigure({ align: 'right' }); }, { discrete: true });
		expect(write()).toBe('Before.\n\n<figure class="align-right"><img src="https://files.example/cart.png" alt="A cart"></figure>\n\nAfter.');
		editor.update(() => { picture().setFigure({ align: 'narrow', caption: 'A cart.' }); }, { discrete: true });
		expect(write()).toContain('<figure class="align-right narrow"><img src="https://files.example/cart.png" alt="A cart"><figcaption>A cart.</figcaption></figure>');
		editor.update(() => { picture().setFigure({ align: 'full', caption: '' }); }, { discrete: true });
		expect(write()).toBe('Before.\n\n![A cart](https://files.example/cart.png)\n\nAfter.');
	});

	test('a caption alone keeps a full-width picture a figure', () => {
		const { editor, write } = load('![A cart](https://files.example/cart.png)');
		editor.update(() => { picture().setFigure({ caption: 'A cart.' }); }, { discrete: true });
		expect(write()).toBe('<figure><img src="https://files.example/cart.png" alt="A cart"><figcaption>A cart.</figcaption></figure>');
	});
});

describe('words an AI wrote', () => {
	const root = $getRoot, range = $createRangeSelection, select = $setSelection;
	const $type = (text: string) => { const selection = $getSelection(); if ($isRangeSelection(selection)) selection.insertText(text); };
	/** Selects from one offset of the paragraph's text to another, counting across its nodes. */
	function $selectText(from: number, to: number) {
		const texts = root().getAllTextNodes();
		const at = (offset: number) => {
			let left = offset;
			for (const node of texts) {
				if (left <= node.getTextContentSize()) return { node, offset: left };
				left -= node.getTextContentSize();
			}
			throw new Error('past the end');
		};
		const selection = range();
		const [a, b] = [at(from), at(to)];
		selection.anchor.set(a.node.getKey(), a.offset, 'text');
		selection.focus.set(b.node.getKey(), b.offset, 'text');
		select(selection);
	}

	test('a marked run is read as a run and written back as it was', () => {
		for (const markdown of [
			'I wrote this. <ai>The machine wrote this.</ai> And I wrote this.',
			'<ai by="Claude">A whole paragraph, with **bold** and a [link](https://example.com/) in it.</ai>',
			'- mine\n- <ai>its</ai>',
			'> a quote with <ai>its words</ai> in it'
		]) {
			expect(load(markdown).write()).toBe(markdown);
			expect(roundTrips(markdown)).toBe(true);
		}
		const { editor } = load('Mine <ai by="Claude">its</ai>');
		editor.read(() => {
			const run = (root().getFirstChild() as ElementNode).getChildAtIndex(1);
			expect($isAiNode(run) && run.getBy()).toBe('Claude');
		});
	});

	test('the button marks the selected words, and takes the mark off words that all have it', () => {
		const { editor, write } = load('One two three four');
		editor.update(() => { $selectText(4, 13); $toggleAi(); }, { discrete: true });
		expect(write()).toBe('One <ai>two three</ai> four');
		editor.update(() => { $selectText(8, 13); $toggleAi(); }, { discrete: true });
		expect(write()).toBe('One <ai>two </ai>three four');
		editor.update(() => { $selectText(0, 18); $toggleAi(); }, { discrete: true });
		expect(write()).toBe('<ai>One two three four</ai>');
	});

	test('words are given to a named AI, to another, and back to the writer', () => {
		const { editor, write } = load('One two three four');
		editor.update(() => { $selectText(4, 13); $setAi('Claude'); }, { discrete: true });
		expect(write()).toBe('One <ai by="Claude">two three</ai> four');
		editor.update(() => { $selectText(8, 13); expect($selectedAi()).toBe('Claude'); $setAi('ChatGPT'); }, { discrete: true });
		expect(write()).toBe('One <ai by="Claude">two </ai><ai by="ChatGPT">three</ai> four');
		editor.update(() => { $selectText(0, 8); expect($selectedAi()).toBeUndefined(); $setAi(null); }, { discrete: true });
		expect(write()).toBe('One two <ai by="ChatGPT">three</ai> four');
		editor.update(() => { $selectText(0, 3); expect($selectedAi()).toBeNull(); }, { discrete: true });
	});

	test('marking across emphasis and a link gives one run', () => {
		const { editor, write } = load('One **two** [three](https://example.com/) four');
		editor.update(() => { $selectText(0, 18); $toggleAi(); }, { discrete: true });
		expect(write().match(/<ai>/g)?.length).toBe(1);
		expect(renderContent(write())).toBe(renderContent('<ai>One **two** [three](https://example.com/) four</ai>'));
	});

	test('typing in the middle of a run parts it, so what is typed is the writer\'s', () => {
		const { editor, write } = load('Mine <ai>One two</ai>');
		editor.update(() => {
			$selectText(9, 9);
			expect($stepOutOfAi()).toBe(true);
			$type('and ');
		}, { discrete: true });
		expect(write()).toBe('Mine <ai>One </ai>and <ai>two</ai>');
		editor.read(() => expect(root().getAllTextNodes().length).toBe(4));
	});

	test('typing at the end of a run lands after it', () => {
		const { editor, write } = load('<ai>One two</ai>');
		editor.update(() => { $selectText(7, 7); $stepOutOfAi(); $type(' three'); }, { discrete: true });
		expect(write()).toBe('<ai>One two</ai> three');
	});

	test('words typed over the end of a run land after it', () => {
		const { editor, write } = load('<ai>One two</ai>');
		editor.update(() => { $selectText(4, 7); expect($typeIntoAi('2')).toBe(true); }, { discrete: true });
		expect(write()).toBe('<ai>One </ai>2');
	});

	test('a new line in the middle of a run parts it, and both halves stay the AI\'s', () => {
		const { editor, write } = load('<ai by="Claude">One two</ai>');
		editor.update(() => {
			$selectText(4, 4);
			$stepOutOfAi();
			($getSelection() as RangeSelection).insertParagraph();
			$type('Mine. ');
		}, { discrete: true });
		expect(write()).toBe('<ai by="Claude">One </ai>\n\nMine. <ai by="Claude">two</ai>');
	});

	test('typing in a link inside a run keeps one link, with what is typed the writer\'s', () => {
		const { editor, write } = load('<ai by="Claude">One [two three](https://example.com/) four</ai>');
		editor.update(() => { $selectText(8, 8); $stepOutOfAi(); $type('and '); }, { discrete: true });
		const markdown = '<ai by="Claude">One </ai>[<ai by="Claude">two </ai>and <ai by="Claude">three</ai>](https://example.com/)<ai by="Claude"> four</ai>';
		expect(write()).toBe(markdown);
		expect(load(markdown).write()).toBe(markdown);
		expect(renderContent(markdown).match(/<a /g)?.length).toBe(1);
	});

	test('a passage is found again by its place in the text, whatever nodes it went into', () => {
		const { editor, write } = load('Mine. One **two** three.\n\n- four\n- five\n\nMine too.');
		editor.update(() => {
			$selectText(5, 6);
			expect($selectedPlaces()).toEqual({ start: 5, end: 6 });
			// Spaces at either end are nobody's words.
			expect($selectPlaces(5, 24 - 4 + 8)).toBe(true);
			$setAi('Claude');
			$caretAt(28);
			expect($selectedPlaces()).toEqual({ start: 28, end: 28 });
			expect($selectPlaces(5, 6)).toBe(false);
		}, { discrete: true });
		expect(write()).toBe('Mine. <ai by="Claude">One **two** three.</ai>\n\n<ai by="Claude">\n\n- four\n- five\n\n</ai>\n\nMine too.');
	});
});

describe('words changed elsewhere', () => {
	test('replace the text and keep the caret in the words it was in', () => {
		const list = transformersFor('');
		const { editor, write } = load('Second paragraph here.');
		editor.update(() => { $getRoot().getFirstChildOrThrow<ElementNode>().getAllTextNodes()[0]!.select(7, 7); }, { discrete: true });
		editor.update(() => $replaceMarkdown('A new first one.\n\nSecond paragraph here, and more.', list, true), { discrete: true });
		expect(write()).toBe('A new first one.\n\nSecond paragraph here, and more.');
		editor.getEditorState().read(() => {
			const selection = $getSelection();
			expect($isRangeSelection(selection)).toBe(true);
			if (!$isRangeSelection(selection)) return;
			// The paragraph's words changed after the caret, so it is found by the words before it.
			expect(selection.anchor.getNode().getTopLevelElementOrThrow().getIndexWithinParent()).toBe(1);
			expect(selection.anchor.offset).toBe(7);
		});
	});

	test('find the caret’s paragraph by its words when blocks come before it', () => {
		const list = transformersFor('');
		const { editor } = load('One.\n\nTwo.');
		editor.update(() => { $getRoot().getChildren<ElementNode>()[1]!.getAllTextNodes()[0]!.select(2, 2); }, { discrete: true });
		editor.update(() => $replaceMarkdown('Zero.\n\nOne.\n\nTwo.', list, true), { discrete: true });
		editor.getEditorState().read(() => {
			const selection = $getSelection();
			if (!$isRangeSelection(selection)) throw new Error('no selection');
			expect(selection.anchor.getNode().getTextContent()).toBe('Two.');
			expect(selection.anchor.offset).toBe(2);
		});
	});

	const picture = (caption: string) => `<figure><img src="/a.png" alt="A"><figcaption>${caption}</figcaption></figure>`;
	const change = (from: string, to: string) => {
		const list = transformersFor('');
		const { editor, write } = load(from);
		const keys = () => editor.read(() => $getRoot().getChildrenKeys());
		const before = keys();
		let added: string[] = [];
		editor.update(() => { added = $replaceMarkdown(to, list, false); }, { discrete: true });
		return { editor, write, before, after: keys(), added };
	};

	test('leave every block that didn’t change as it is, and say which are new', () => {
		const from = `One.\n\n${picture('First')}\n\n- A\n- B\n\nTwo.`;
		const { write, before, after, added } = change(from, `Zero.\n\nOne.\n\n${picture('First')}\n\nNew.\n\n- A\n- B`);
		expect(write()).toBe(`Zero.\n\nOne.\n\n${picture('First')}\n\nNew.\n\n- A\n- B`);
		expect(after).toEqual([added[0], before[0], before[1], added[1], before[2]]);
	});

	test('caption a picture where it is, without drawing it again', () => {
		const { write, before, after, added } = change(`${picture('First')}\n\nOne.`, `Zero.\n\n${picture('Second')}\n\nOne.`);
		expect(write()).toBe(`Zero.\n\n${picture('Second')}\n\nOne.`);
		expect(after).toEqual([added[0], ...before]);
	});

	test('keep a picture that is still uploading, and an empty line just begun', () => {
		const list = transformersFor('');
		const { editor } = load('One.');
		const mark = '![Uploading a…]()';
		editor.update(() => { $getRoot().append($createUploadingFigureNode({ src: 'blob:a', alt: 'a', caption: '', align: 'full' }, mark), $createParagraphNode()); }, { discrete: true });
		const before = editor.read(() => $getRoot().getChildrenKeys());
		editor.update(() => { $replaceMarkdown(`One.\n\n${mark}\n\nTwo.`, list, false); }, { discrete: true });
		editor.read(() => {
			expect($getRoot().getChildrenKeys().filter(key => before.includes(key))).toEqual(before);
			expect($isFigureNode($getRoot().getChildAtIndex(1))).toBe(true);
		});
	});

	test('can empty the text, and fill it again', () => {
		expect(change('One.\n\nTwo.', '').write()).toBe('');
		expect(change('', 'One.\n\nTwo.').write().trim()).toBe('One.\n\nTwo.');
	});
});

describe('a passage of an AI\'s over several blocks', () => {
	const passage = '<ai by="Claude">\n\n## Open questions\n\n- Is it **sincere**?\n- Whose [judgement](https://example.com/)?\n\nA paragraph.\n\n---\n\n1. One\n\n</ai>';

	test('is written under one mark and read back from it', () => {
		const { editor, write } = load(`Mine.\n\n${passage}\n\nMine too.`);
		expect(write()).toBe(`Mine.\n\n${passage}\n\nMine too.`);
		expect(roundTrips(`Mine.\n\n${passage}\n\nMine too.`)).toBe(true);
		editor.read(() => {
			expect($getRoot().getTextContent()).not.toContain('<');
			// Five runs in the editor, the first of which carries the maker's mark.
			expect($carriedOnRuns().size).toBe(4);
		});
	});

	test('marks on each paragraph become one', () => {
		const each = '<ai by="Claude">One.</ai>\n\n<ai by="Claude">Two.</ai>\n\n<ai by="ChatGPT">Three.</ai>';
		expect(load(each).write()).toBe('<ai by="Claude">\n\nOne.\n\nTwo.\n\n</ai>\n\n<ai by="ChatGPT">Three.</ai>');
		expect(roundTrips(each)).toBe(true);
	});

	test('the writer\'s words in it part it', () => {
		const each = '<ai>One.</ai>\n\n<ai>Two</ai> and mine.\n\n<ai>Three.</ai>';
		const { editor, write } = load(each);
		expect(write()).toBe(each);
		editor.read(() => expect($carriedOnRuns().size).toBe(1));
	});

	test('a list alone is a passage, a single line is not, and code after it stays out', () => {
		expect(joinAiBlocks('- <ai>a</ai>\n- <ai>b</ai>\n\n```\n<ai>x</ai>\n```')).toBe('<ai>\n\n- a\n- b\n\n</ai>\n\n```\n<ai>x</ai>\n```');
		expect(joinAiBlocks('# <ai>a</ai>\n\n- <ai>b</ai> c')).toBe('# <ai>a</ai>\n\n- <ai>b</ai> c');
	});

	test('it renders with the words and counts it had', () => {
		expect(renderContent('<ai by="Claude">\n\n- a\n- b\n\nc\n\n</ai>').match(/<ai /g)?.length).toBe(1);
	});
});

describe('video embeds', () => {
	const types = (markdown: string) => load(markdown).editor.read(() => $getRoot().getChildren().map(node => node.getType()));
	const link = 'https://www.youtube.com/watch?v=qFvdKk6u3Ao';

	test('an address on a line of its own is a player, written back as it was', () => {
		for (const line of [link, 'https://youtu.be/qFvdKk6u3Ao?t=30', 'https://vimeo.com/3514904', '<iframe width="500" height="281" src="http://www.youtube.com/embed/1-g6ypONbiA" frameborder="0"></iframe>']) {
			const markdown = `Before.\n\n${line}\n\nAfter.`;
			expect(types(markdown)).toEqual(['paragraph', 'embed', 'paragraph']);
			expect(load(markdown).write()).toBe(markdown);
			expect(roundTrips(markdown)).toBe(true);
		}
	});

	test('an address among words, or for something else, stays text', () => {
		for (const markdown of [`See ${link}`, `${link}\nand more`, `Before\n${link}`, 'https://example.com/youtube', 'https://vimeo.com/caseyagollan', `[A film](${link})`, `- ${link}`]) {
			expect(types(markdown)).not.toContain('embed');
			expect(roundTrips(markdown)).toBe(true);
		}
	});

	test('pasted on an empty line it becomes a player, with the caret below it', () => {
		const { editor, write } = load('Before.');
		editor.update(() => {
			const line = $createParagraphNode();
			$getRoot().append(line);
			line.select();
			expect($pasteEmbed(link)).toBe(true);
			($getSelection() as RangeSelection).insertText('After.');
		}, { discrete: true });
		expect(write()).toBe(`Before.\n\n${link}\n\nAfter.`);
	});

	test('pasted after words it is pasted as usual', () => {
		const { editor } = load('Before.');
		editor.update(() => {
			$getRoot().selectEnd();
			expect($pasteEmbed(link)).toBe(false);
		}, { discrete: true });
	});

	test('Enter at the end of a typed address makes it a player; within it, not', () => {
		const typed = (at: number) => {
			const { editor } = load('');
			let made = false;
			editor.update(() => {
				const text = $createTextNode(link);
				$getRoot().clear().append($createParagraphNode().append(text));
				text.select(at, at);
				made = $embedOnEnter();
			}, { discrete: true });
			return made;
		};
		expect(typed(link.length)).toBe(true);
		expect(typed(5)).toBe(false);
	});

	test('a player stays the same one when words around it change elsewhere', () => {
		const { editor, write } = load(`Before.\n\n${link}`);
		const key = editor.read(() => $getRoot().getChildAtIndex(1)!.getKey());
		editor.update(() => { $replaceMarkdown(`Before, changed.\n\n${link}\n\nAfter.`, transformersFor(), false); }, { discrete: true });
		expect(editor.read(() => $getRoot().getChildAtIndex(1)!.getKey())).toBe(key);
		expect(write()).toBe(`Before, changed.\n\n${link}\n\nAfter.`);
	});
});
