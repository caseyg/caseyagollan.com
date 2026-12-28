import { $applyNodeReplacement, $createParagraphNode, $getSelection, $isParagraphNode, $isRangeSelection, DecoratorNode, type EditorConfig, type LexicalEditor, type LexicalNode, type NodeKey, type SerializedLexicalNode, type Spread } from 'lexical';
import type { MultilineElementTransformer } from '@lexical/markdown';
import { embeddedVideo, type EmbeddedVideo } from '$lib/embedded-video';
import { renderContent } from '$lib/utils/renderContent';
import EmbedBlock from './EmbedBlock.svelte';

type SerializedEmbedNode = Spread<{ source: string }, SerializedLexicalNode>;

/** A line that could be a player: an address and nothing else, or a pasted `<iframe>`. */
const PLAYER_LINE = /^(?:https?:\/\/\S+|<iframe\s[^>]*>\s*<\/iframe>)$/;

/** The YouTube or Vimeo video a line of Markdown is drawn as on the post, if it is: the renderer has the say. */
export function playedVideo(line: string): EmbeddedVideo | undefined {
	const source = line.trim();
	if (!PLAYER_LINE.test(source) || !/youtu|vimeo/i.test(source)) return undefined;
	const player = /<iframe[^>]*\ssrc="([^"]+)"/.exec(renderContent(source, 'markdown'))?.[1];
	return player ? embeddedVideo(player) : undefined;
}

/** A YouTube or Vimeo player in the rich editor. It is written back as the very line it was read from. */
export class EmbedNode extends DecoratorNode<unknown> {
	__source: string;

	static getType() { return 'embed'; }
	static clone(node: EmbedNode) { return new EmbedNode(node.__source, node.__key); }
	static importJSON(json: SerializedEmbedNode) { return $createEmbedNode(json.source); }

	constructor(source: string, key?: NodeKey) {
		super(key);
		this.__source = source;
	}

	exportJSON(): SerializedEmbedNode {
		return { ...super.exportJSON(), type: 'embed', version: 1, source: this.__source };
	}

	createDOM(): HTMLElement {
		const element = document.createElement('div');
		element.className = 'md-embed';
		return element;
	}

	updateDOM() { return false; }
	isInline() { return false; }
	isKeyboardSelectable() { return true; }
	toMarkdown(): string { return this.getLatest().__source; }
	/** What copying it as words gives. */
	getTextContent() { return this.toMarkdown(); }

	decorate(_editor: LexicalEditor, _config: EditorConfig) {
		return {
			componentClass: EmbedBlock,
			updateProps: (props: Record<string, unknown>) => {
				props.nodeKey = this.__key;
				props.video = playedVideo(this.__source);
			}
		};
	}
}

export function $createEmbedNode(source: string): EmbedNode {
	return $applyNodeReplacement(new EmbedNode(source.trim()));
}

export function $isEmbedNode(node: LexicalNode | null | undefined): node is EmbedNode {
	return node instanceof EmbedNode;
}

/** Reads a video's address on a line of its own, with nothing but blank lines around it, into a player. */
export const EMBED: MultilineElementTransformer = {
	type: 'multiline-element',
	dependencies: [EmbedNode],
	regExpStart: /^(?:https?:\/\/|<iframe\s)/,
	handleImportAfterStartMatch({ lines, rootNode, startLineIndex }) {
		if (lines[startLineIndex - 1]?.trim() || lines[startLineIndex + 1]?.trim()) return null;
		const line = lines[startLineIndex];
		if (!playedVideo(line)) return null;
		rootNode.append($createEmbedNode(line));
		return [true, startLineIndex];
	},
	replace: () => false,
	export: node => ($isEmbedNode(node) ? node.toMarkdown() : null)
};

/** The paragraph of the post the caret is in, unless it is inside a list, a quote or a selection. */
function $paragraphAtCaret() {
	const selection = $getSelection();
	if (!$isRangeSelection(selection) || !selection.isCollapsed()) return null;
	const top = selection.anchor.getNode().getTopLevelElement();
	return $isParagraphNode(top) ? top : null;
}

/** Puts a player in a paragraph's place, with the caret on the line below. */
function $play(paragraph: LexicalNode, source: string): void {
	const player = $createEmbedNode(source);
	paragraph.replace(player);
	const next = player.getNextSibling();
	if ($isParagraphNode(next)) next.selectStart();
	else {
		const line = $createParagraphNode();
		player.insertAfter(line);
		line.select();
	}
}

/** A video's address pasted on an empty line becomes its player. */
export function $pasteEmbed(text: string): boolean {
	const paragraph = $paragraphAtCaret();
	if (!paragraph || paragraph.getTextContent().trim() || !playedVideo(text)) return false;
	$play(paragraph, text);
	return true;
}

/** Enter after a video's address on a line of its own turns the line into its player. */
export function $embedOnEnter(): boolean {
	const paragraph = $paragraphAtCaret();
	if (!paragraph) return false;
	const text = paragraph.getTextContent();
	const selection = $getSelection();
	if (!$isRangeSelection(selection) || !playedVideo(text)) return false;
	// Only from the end of the address: elsewhere Enter parts the line as usual.
	const { anchor } = selection;
	const last = paragraph.getLastDescendant();
	const atEnd = anchor.type === 'text' ? !!last && anchor.getNode().is(last) && anchor.offset === last.getTextContentSize() : anchor.offset === paragraph.getChildrenSize();
	if (!atEnd) return false;
	$play(paragraph, text);
	return true;
}
