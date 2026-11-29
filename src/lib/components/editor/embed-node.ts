import { $applyNodeReplacement, DecoratorNode, type EditorConfig, type LexicalEditor, type LexicalNode, type NodeKey, type SerializedLexicalNode, type Spread } from 'lexical';
import type { MultilineElementTransformer } from '@lexical/markdown';
import { tableIdOf } from '$lib/table-post';
import TableEmbedBlock from './TableEmbedBlock.svelte';

type SerializedTableEmbedNode = Spread<{ table: string; source: string }, SerializedLexicalNode>;

/**
 * A table in the rich editor: a line holding only a table's address, which the post draws as the
 * table (`renderContent`). It is drawn the same way here and written back as the line it was read from.
 */
export class TableEmbedNode extends DecoratorNode<unknown> {
	__table: string;
	__source: string;

	static getType() { return 'table-embed'; }
	static clone(node: TableEmbedNode) { return new TableEmbedNode(node.__table, node.__source, node.__key); }
	static importJSON(json: SerializedTableEmbedNode) { return $createTableEmbedNode(json.table, json.source); }

	constructor(table: string, source: string, key?: NodeKey) {
		super(key);
		this.__table = table;
		this.__source = source;
	}

	exportJSON(): SerializedTableEmbedNode {
		return { ...super.exportJSON(), type: 'table-embed', version: 1, table: this.__table, source: this.__source };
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
	getTextContent() { return this.getLatest().__source; }

	decorate(_editor: LexicalEditor, _config: EditorConfig) {
		return {
			componentClass: TableEmbedBlock,
			updateProps: (props: Record<string, unknown>) => {
				props.nodeKey = this.__key;
				props.table = this.__table;
			}
		};
	}
}

export function $createTableEmbedNode(table: string, source: string): TableEmbedNode {
	return $applyNodeReplacement(new TableEmbedNode(table, source));
}

export function $isTableEmbedNode(node: LexicalNode | null | undefined): node is TableEmbedNode {
	return node instanceof TableEmbedNode;
}

/** Reads a table's address standing as a paragraph of its own into the table. In a sentence, or a line among others, it stays a link. */
export const TABLE_EMBED: MultilineElementTransformer = {
	type: 'multiline-element',
	dependencies: [TableEmbedNode],
	regExpStart: /^https:\/\/(?:www\.)?caseyagollan\.com\/tables\//,
	handleImportAfterStartMatch({ lines, rootNode, startLineIndex }) {
		const line = lines[startLineIndex].trim();
		const table = tableIdOf(line);
		if (!table || lines[startLineIndex - 1]?.trim() || lines[startLineIndex + 1]?.trim()) return null;
		rootNode.append($createTableEmbedNode(table, line));
		return [true, startLineIndex];
	},
	replace: () => false,
	export: node => ($isTableEmbedNode(node) ? node.toMarkdown() : null)
};
