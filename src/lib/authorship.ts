import { fromHtml } from 'hast-util-from-html';
import type { Nodes } from 'hast';

/**
 * Authorship: who wrote which words of a post. Words an AI wrote are wrapped in `<ai>…</ai>`
 * (optionally `<ai by="Claude">`), in Markdown and HTML alike; everything else is Casey's.
 * From those marks comes the post's AI Attribution statement (https://aiattribution.github.io).
 */
export interface Authorship {
	/** Words in the text, and how many of them an AI wrote. */
	words: number;
	aiWords: number;
	/** The AIs named by `by`, in the order met. */
	by: string[];
}

/**
 * The models whose words have a look of their own: their maker's face and colour. A mark belongs
 * to one when its `by` holds any of `match`, whatever else it says ("Claude", "claude-sonnet",
 * "Anthropic's Claude"). The selectors under `ai` in src/app.css say the same and must be kept in
 * step; any other `by`, or none, gets the general face (iA Writer Duo, light gray).
 *
 * `face` is what the site serves, always openly licensed. `own` is the maker's own face where
 * that one isn't: it is named first in the font stack, so a reader who has it installed sees
 * it, and its files are never copied to or linked from this site.
 */
export interface AiModel {
	id: string;
	/** What the editor writes in `by`. */
	name: string;
	maker: string;
	match: string[];
	face: string;
	own?: string;
	/** The maker's colour as given, and the tokens for the face, that colour and the ink of the words. */
	brand: string;
	font: string;
	color: string;
}
const model = (id: string, name: string, maker: string, match: string[], face: string, brand: string, own?: string): AiModel =>
	({ id, name, maker, match, face, own, brand, font: `--font-ai-${id}`, color: `--text-ai-${id}` });
export const AI_MODELS: AiModel[] = [
	model('claude', 'Claude', 'Anthropic', ['claude', 'anthropic'], 'Source Serif 4', '#d97757', 'Anthropic Serif'),
	model('chatgpt', 'ChatGPT', 'OpenAI', ['gpt', 'openai'], 'Inter', '#000000', 'OpenAI Sans'),
	model('gemini', 'Gemini', 'Google', ['gemini', 'google'], 'Google Sans Flex', '#4285f4'),
	model('glm', 'GLM', 'Z.ai', ['glm', 'z.ai', 'zhipu'], 'Geist', '#000000'),
	model('deepseek', 'DeepSeek', 'DeepSeek', ['deepseek'], 'DM Sans', '#4d6bfe')
];
/** Any AI the list doesn't name, or a mark that names none. */
export const AI_GENERAL = { face: 'iA Writer Duo', font: '--font-ai', color: '--text-ai' };

/** The model a mark's `by` belongs to, if it is one with a look of its own. */
export function aiModel(by: string | null | undefined): AiModel | undefined {
	const said = (by ?? '').toLowerCase();
	return said ? AI_MODELS.find(one => one.match.some(word => said.includes(word))) : undefined;
}

/**
 * What a mark says about who wrote its words, for the tip shown over them: the maker and the
 * model as the mark names it ("Anthropic · Claude Fable 5.2"), the name alone for a model the
 * list doesn't know, and "AI" for a mark that names none.
 */
export function aiLabel(by: string | null | undefined): string {
	const said = (by ?? '').trim();
	if (!said) return 'AI';
	const known = aiModel(said);
	if (!known) return said;
	// "OpenAI" alone names the maker, not a model.
	if (said.toLowerCase() === known.maker.toLowerCase()) return known.maker === known.name ? known.name : `${known.maker} · ${known.name}`;
	return said.toLowerCase().includes(known.maker.toLowerCase()) ? said : `${known.maker} · ${said}`;
}

const SKIPPED = new Set(['script', 'style', 'template', 'pre', 'code', 'iframe']);
const count = (text: string) => text.match(/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu)?.length ?? 0;

export function authorship(html: string): Authorship {
	const found: Authorship = { words: 0, aiWords: 0, by: [] };
	if (!html) return found;
	(function walk(node: Nodes, ai: boolean) {
		if (node.type === 'text') {
			const words = count(node.value);
			found.words += words;
			if (ai) found.aiWords += words;
			return;
		}
		if (node.type === 'element') {
			if (SKIPPED.has(node.tagName)) return;
			if (node.tagName === 'ai') {
				ai = true;
				const by = typeof node.properties.by === 'string' ? node.properties.by.trim() : '';
				if (by && !found.by.includes(by)) found.by.push(by);
			}
		}
		if ('children' in node) for (const child of node.children) walk(child, ai);
	})(fromHtml(html, { fragment: true }), false);
	return found;
}

export const AI_ATTRIBUTION_URL = 'https://aiattribution.github.io/interpret-attribution';
const VERSION = 'v1.0';
const PROPORTIONS: [code: string, name: string][] = [['EAI', 'Entirely AI'], ['PAI', 'Primarily AI'], ['HAb', 'Human-AI blend'], ['Ph', 'Primarily human'], ['Eh', 'Entirely human']];

export interface Attribution {
	/** The abbreviated statement, e.g. "AIA Ph Nc Hin R Claude v1.0". */
	short: string;
	/** The same in words, e.g. "AIA Primarily human, New content, Human-initiated, Reviewed, Claude v1.0". */
	full: string;
}

/**
 * The AI Attribution statement for a text, from its marks: how much of it an AI wrote (all,
 * most, about half, some), as new content Casey asked for and read before posting. Nothing
 * for a text with no AI words: an unmarked post makes no claim either way.
 */
export function attribution(found: Authorship): Attribution | undefined {
	if (!found.aiWords || !found.words) return undefined;
	const share = found.aiWords / found.words;
	const [code, name] = PROPORTIONS[share >= 1 ? 0 : share > 0.6 ? 1 : share >= 0.4 ? 2 : 3];
	const model = found.by.join(', ');
	return {
		short: ['AIA', code, 'Nc', 'Hin', 'R', model, VERSION].filter(Boolean).join(' '),
		full: `AIA ${[name, 'New content', 'Human-initiated', 'Reviewed', [model, VERSION].filter(Boolean).join(' ')].join(', ')}`
	};
}

/** A statement written by hand (the `ai-attribution` property), with its words where it can be read. */
export function statedAttribution(value: unknown): Attribution | undefined {
	const short = (Array.isArray(value) ? value[0] : value);
	if (typeof short !== 'string' || !/^AIA\s+\S/.test(short.trim())) return undefined;
	const NAMES: Record<string, string> = { ...Object.fromEntries(PROPORTIONS), Se: 'Stylistic edits', Ce: 'Content edits', Nc: 'New content', Hin: 'Human-initiated', Ain: 'AI-initiated', R: 'Reviewed', Nr: 'No human review' };
	const parts = short.trim().split(/\s+/).slice(1);
	const version = /^v\d/.test(parts.at(-1) ?? '') ? parts.pop()! : '';
	const codes: string[] = [];
	while (parts.length && NAMES[parts[0]]) codes.push(NAMES[parts.shift()!]);
	const model = parts.join(' ');
	return { short: short.trim().replace(/\s+/g, ' '), full: `AIA ${[...codes, [model, version].filter(Boolean).join(' ')].filter(Boolean).join(', ')}` };
}

/**
 * The warning a social copy of the post goes out under, when an AI wrote any of its words:
 * "Partly written by AI: Claude Fable 5.2, gpt-5", or "Written by AI" when all of them are an
 * AI's and no mark names one. Nothing for a post that is all the writer's.
 */
export function aiWarning(html: string): string | undefined {
	const found = authorship(html);
	if (!found.aiWords) return undefined;
	const lead = found.aiWords >= found.words ? 'Written by AI' : 'Partly written by AI';
	return found.by.length ? `${lead}: ${found.by.join(', ')}` : lead;
}

/** A post's statement: the one written on it, else the one its marks give. */
export function postAttribution(html: string, stated?: unknown): Attribution | undefined {
	return statedAttribution(stated) ?? attribution(authorship(html));
}
