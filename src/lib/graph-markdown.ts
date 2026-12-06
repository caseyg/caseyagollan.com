import type { InsightSource } from './insight-types';
import { domainOf, httpUrl, urlKey } from './graph-curation';

/*
 * The homepage graph as a Markdown file: a nested list hanging off Casey, where a line is a topic
 * or, written as a Markdown link, a page shown under the topic above it. Under a rule come the
 * connections that don't nest (`- A -> B`), and topics joined to nothing yet (`- A`).
 */

export const CENTER = 'Casey';

export interface Node {
	id: string;
	type: 'center' | 'category' | 'subcategory' | 'node' | 'citation' | 'loading';
	parent: string | null;
	selected: boolean;
	x?: number;
	y?: number;
	fx?: number | null;
	fy?: number | null;
	// Citation-specific fields
	url?: string;
	title?: string;
	page_age?: string | null;
	cited_text?: string | null;
	pinned?: boolean;
}

export interface Link {
	source: string | Node;
	target: string | Node;
}

export interface GraphLink {
	source: string;
	target: string;
	/** Written under the rule as `source -> target` instead of nested under its source. */
	cross: boolean;
}

export interface GraphDoc {
	/** Topic names in the order the file names them, without Casey. */
	topics: string[];
	links: GraphLink[];
	/** Pages shown under a topic, in file order. */
	sources: { topic: string; source: InsightSource }[];
	/** How deep each topic first sits in the list (1 for Casey's own), which decides how it is drawn. */
	depth: Record<string, number>;
	/** Connections naming a topic the file doesn't have, kept as written. */
	loose: string[];
}

export const MAX_NAME = 200;
const MAX_BYTES = 64 * 1024;
const LINK = /^\[((?:\\.|[^\]\\])*)\]\((\S+?)(?:\s+"((?:\\.|[^"\\])*)")?\)$/;
const unescape = (value: string) => value.replace(/\\(.)/g, '$1');

function readSource(text: string): InsightSource | null {
	const match = LINK.exec(text);
	const url = match && httpUrl(match[2]);
	if (!match || !url) return null;
	return { url, title: unescape(match[1]).trim() || domainOf(url) || url, page_age: null, cited_text: match[3] ? unescape(match[3]) : null };
}

function writeSource(source: InsightSource): string {
	const title = source.title.replace(/\s+/g, ' ').trim().replace(/[\\[\]]/g, '\\$&');
	const url = source.url.replace(/[()\s]/g, (char) => encodeURIComponent(char).replace('(', '%28').replace(')', '%29'));
	const text = source.cited_text?.replace(/\s+/g, ' ').trim().replace(/[\\"]/g, '\\$&');
	return `[${title}](${url}${text ? ` "${text}"` : ''})`;
}

/** A topic's name as the file can hold it, or null for one it can't. */
export function topicName(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const name = value.replace(/\s+/g, ' ').trim();
	if (!name || name.length > MAX_NAME) return null;
	if (name.includes('->') || name === '---' || name.startsWith('<!--') || /^(citation|loading):/.test(name) || LINK.test(name)) return null;
	return name;
}

/** Brackets in an address are written encoded, so both spellings are one page. */
const pageKey = (url: string) => urlKey(url).replace(/%28/gi, '(').replace(/%29/gi, ')');
const sameSource = (a: string, b: string) => pageKey(a) === pageKey(b);

function pushSource(doc: GraphDoc, topic: string, source: InsightSource) {
	if (!doc.sources.some((kept) => kept.topic === topic && sameSource(kept.source.url, source.url))) doc.sources.push({ topic, source });
}

function pushLink(doc: GraphDoc, source: string, target: string, cross: boolean) {
	if (source === target || doc.links.some((link) => link.source === source && link.target === target)) return;
	doc.links.push({ source, target, cross });
}

export function parseGraph(markdown: string): GraphDoc {
	const doc: GraphDoc = { topics: [], links: [], sources: [], depth: {}, loose: [] };
	const known = new Set<string>([CENTER]);
	const stack: { indent: number; id: string }[] = [{ indent: -2, id: CENTER }];
	const arrows: { line: string; source: string; target: string }[] = [];
	let under = false;

	const topic = (id: string, depth: number) => {
		if (known.has(id)) return;
		known.add(id);
		doc.topics.push(id);
		doc.depth[id] = depth;
	};

	for (const line of markdown.split('\n')) {
		const trimmed = line.trim();
		if (!trimmed || line.startsWith('#') || trimmed.startsWith('<!--')) continue;
		if (trimmed === '---') { under = true; continue; }
		const item = /^(\s*)-\s+(.+)$/.exec(line);
		if (!item) continue;
		const content = item[2].trim();
		if (under) {
			const arrow = /^(.+?)\s*->\s*(.+)$/.exec(content);
			if (arrow) arrows.push({ line: trimmed, source: arrow[1].trim(), target: arrow[2].trim() });
			else if (topicName(content)) topic(content, 3);
			continue;
		}
		const indent = item[1].length;
		while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
		const parent = stack[stack.length - 1].id;
		const source = readSource(content);
		if (source) { pushSource(doc, parent, source); continue; }
		topic(content, indent / 2 + 1);
		pushLink(doc, parent, content, false);
		stack.push({ indent, id: content });
	}

	for (const arrow of arrows) {
		const source = readSource(arrow.target);
		if (!known.has(arrow.source) || !(source || known.has(arrow.target))) doc.loose.push(arrow.line);
		else if (source) pushSource(doc, arrow.source, source);
		else pushLink(doc, arrow.source, arrow.target, true);
	}
	return doc;
}

export function serializeGraph(doc: GraphDoc): string {
	const lines: string[] = [];
	const written = new Set<GraphLink>();
	const opened = new Set<string>([CENTER]);
	const walk = (parent: string, depth: number) => {
		const pad = '  '.repeat(depth);
		for (const link of doc.links) {
			if (link.cross || link.source !== parent) continue;
			written.add(link);
			lines.push(`${pad}- ${link.target}`);
			if (!opened.has(link.target)) {
				opened.add(link.target);
				walk(link.target, depth + 1);
			}
		}
		for (const kept of doc.sources) if (kept.topic === parent) lines.push(`${pad}- ${writeSource(kept.source)}`);
	};
	walk(CENTER, 0);

	const arrows = [
		...doc.links.filter((link) => !written.has(link)).map((link) => `- ${link.source} -> ${link.target}`),
		...doc.sources.filter((kept) => !opened.has(kept.topic)).map((kept) => `- ${kept.topic} -> ${writeSource(kept.source)}`),
		...doc.loose
	];
	const alone = doc.topics.filter((id) => !opened.has(id));
	if (arrows.length || alone.length) lines.push('', '---');
	if (arrows.length) lines.push('', '## Cross-links', '<!-- Format: source -> target -->', ...arrows);
	if (alone.length) lines.push('', '## Unconnected', ...alone.map((id) => `- ${id}`));
	return `${lines.join('\n')}\n`;
}

/** The file as this module writes it, or null for something that isn't a graph or is too long. */
export function cleanGraph(value: unknown): string | null {
	if (typeof value !== 'string' || new TextEncoder().encode(value).length > MAX_BYTES) return null;
	const doc = parseGraph(value);
	return doc.topics.length ? serializeGraph(doc) : null;
}

/** A short name for one version of the file, to tell whether a copy is an earlier one. */
export function graphHash(markdown: string): string {
	let hash = 0x811c9dc5;
	for (const char of markdown.trim()) {
		hash ^= char.codePointAt(0)!;
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(16).padStart(8, '0');
}

/** What the homepage draws: topics and their connections, and each topic's pages. */
export function graphView(doc: GraphDoc): { nodes: Node[]; links: Link[]; sources: Record<string, InsightSource[]> } {
	const parent = new Map<string, string>();
	for (const link of doc.links) if (!parent.has(link.target) && link.target !== CENTER) parent.set(link.target, link.source);
	const type = (id: string): Node['type'] => (doc.depth[id] === 1 ? 'category' : doc.depth[id] === 2 ? 'subcategory' : 'node');
	const sources: Record<string, InsightSource[]> = {};
	for (const kept of doc.sources) (sources[kept.topic] ??= []).push(kept.source);
	return {
		nodes: [
			{ id: CENTER, type: 'center', parent: null, selected: false },
			...doc.topics.map((id): Node => ({ id, type: type(id), parent: parent.get(id) ?? null, selected: false }))
		],
		links: doc.links.map((link) => ({ source: link.source, target: link.target })),
		sources
	};
}

export const sourceNodeId = (topic: string, url: string) => `citation:${topic}:${urlKey(url)}`;

/** Everything in the file as one graph, pages included, for the editor. */
export function editorGraph(doc: GraphDoc): { nodes: Node[]; links: { source: string; target: string }[] } {
	const view = graphView(doc);
	const nodes = [...view.nodes];
	const links = doc.links.map((link) => ({ source: link.source, target: link.target }));
	for (const { topic, source } of doc.sources) {
		const id = sourceNodeId(topic, source.url);
		nodes.push({ id, type: 'citation', parent: topic, selected: false, url: source.url, title: source.title, cited_text: source.cited_text });
		links.push({ source: topic, target: id });
	}
	return { nodes, links };
}

export type GraphEdit =
	| { edit: 'add-topic'; name: string; parent?: string }
	| { edit: 'rename-topic'; id: string; name: string }
	| { edit: 'remove-topic'; id: string }
	| { edit: 'move-topic'; id: string; parent: string }
	| { edit: 'add-source'; topic: string; source: InsightSource }
	| { edit: 'remove-source'; topic: string; url: string }
	| { edit: 'connect'; source: string; target: string }
	| { edit: 'disconnect'; source: string; target: string };

const has = (doc: GraphDoc, id: string) => id === CENTER || doc.topics.includes(id);
/** Nested somewhere in the list, so the file can write what hangs off it as nested lines. */
const rooted = (doc: GraphDoc, id: string) => id === CENTER || doc.links.some((link) => !link.cross && link.target === id);

function connect(doc: GraphDoc, a: string, b: string) {
	if (a === b || !has(doc, a) || !has(doc, b)) return;
	if (doc.links.some((link) => (link.source === a && link.target === b) || (link.source === b && link.target === a))) return;
	// A connection reads from the side that already hangs off Casey.
	if (b === CENTER || (!rooted(doc, a) && rooted(doc, b))) [a, b] = [b, a];
	doc.links.push({ source: a, target: b, cross: rooted(doc, b) });
}

/** A topic left with only arrow connections nests under the first of them. */
function settle(doc: GraphDoc) {
	for (const id of doc.topics) {
		if (rooted(doc, id)) continue;
		const link = doc.links.find((one) => one.cross && one.target === id);
		if (link) link.cross = false;
	}
}

function applyEdit(doc: GraphDoc, edit: GraphEdit) {
	switch (edit.edit) {
		case 'add-topic': {
			const name = topicName(edit.name);
			if (!name || name === CENTER) return;
			if (!has(doc, name)) doc.topics.push(name);
			if (edit.parent) connect(doc, edit.parent, name);
			return;
		}
		case 'rename-topic': {
			const name = topicName(edit.name);
			if (!name || edit.id === CENTER || !doc.topics.includes(edit.id) || has(doc, name)) return;
			const to = (id: string) => (id === edit.id ? name : id);
			doc.topics = doc.topics.map(to);
			doc.links = doc.links.map((link) => ({ ...link, source: to(link.source), target: to(link.target) }));
			doc.sources = doc.sources.map((kept) => ({ ...kept, topic: to(kept.topic) }));
			return;
		}
		case 'move-topic': {
			const { id, parent } = edit;
			if (id === CENTER || id === parent || !doc.topics.includes(id) || !has(doc, parent)) return;
			// Never under itself: what hangs off the topic comes along, so none of it can be the new place.
			const below = new Set([id]);
			for (let grew = true; grew; ) {
				grew = false;
				for (const link of doc.links) if (!link.cross && below.has(link.source) && !below.has(link.target)) { below.add(link.target); grew = true; }
			}
			if (below.has(parent)) return;
			const joins = (link: GraphLink) => (link.source === parent && link.target === id) || (link.source === id && link.target === parent);
			// Out of every place it was nested, and no second line to where it is going.
			doc.links = doc.links.filter((link) => !(joins(link) || (!link.cross && link.target === id)));
			doc.links.push({ source: parent, target: id, cross: false });
			return;
		}
		case 'remove-topic':
			if (edit.id === CENTER) return;
			doc.topics = doc.topics.filter((id) => id !== edit.id);
			doc.links = doc.links.filter((link) => link.source !== edit.id && link.target !== edit.id);
			doc.sources = doc.sources.filter((kept) => kept.topic !== edit.id);
			return;
		case 'add-source':
			if (has(doc, edit.topic) && httpUrl(edit.source.url)) pushSource(doc, edit.topic, edit.source);
			return;
		case 'remove-source':
			doc.sources = doc.sources.filter((kept) => !(kept.topic === edit.topic && sameSource(kept.source.url, edit.url)));
			return;
		case 'connect':
			connect(doc, edit.source, edit.target);
			return;
		case 'disconnect':
			doc.links = doc.links.filter((link) => !((link.source === edit.source && link.target === edit.target) || (link.source === edit.target && link.target === edit.source)));
			return;
	}
}

/** The file after one change in the editor. */
export function editGraph(markdown: string, ...edits: GraphEdit[]): string {
	const doc = parseGraph(markdown);
	for (const edit of edits) applyEdit(doc, edit);
	settle(doc);
	return serializeGraph(doc);
}

/** The file with pages kept elsewhere (the homepage menu's "Always show") written into it. */
export function withSources(markdown: string, pinned: Record<string, InsightSource[]>): string {
	const edits = Object.entries(pinned).flatMap(([topic, sources]) => sources.map((source): GraphEdit => ({ edit: 'add-source', topic, source })));
	return edits.length ? editGraph(markdown, ...edits) : markdown;
}

/** The copy the site keeps of the last save, with the names of the versions it came after. */
export interface SavedGraph {
	markdown: string;
	replaces: string[];
}

/**
 * Which file to draw: the build's, or the saved copy when the build's is an earlier version of it.
 * A build made from a file changed some other way (edited on GitHub) is none of those, and wins.
 */
export function currentGraph(built: string, saved: SavedGraph | null | undefined): string {
	if (!saved || saved.markdown.trim() === built.trim()) return built;
	return saved.replaces.includes(graphHash(built)) ? saved.markdown : built;
}

/** Pages kept as "Always show" that the file doesn't have yet, for topics it does. */
export function sourcesToAdd(markdown: string, pinned: Record<string, InsightSource[]>): Record<string, InsightSource[]> {
	const doc = parseGraph(markdown);
	const result: Record<string, InsightSource[]> = {};
	for (const [topic, sources] of Object.entries(pinned)) {
		if (!has(doc, topic)) continue;
		const fresh = sources.filter((source) => !doc.sources.some((kept) => kept.topic === topic && sameSource(kept.source.url, source.url)));
		if (fresh.length) result[topic] = fresh;
	}
	return result;
}
