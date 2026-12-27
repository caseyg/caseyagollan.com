import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';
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
 * `face` is bundled with the site. When `own` is set, the CSS loads that face from R2
 * first and uses the bundled face as a fallback.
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
	model('chatgpt', 'ChatGPT', 'OpenAI', ['gpt', 'openai'], 'Inter', '#10a37f', 'OpenAI Sans'),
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

/**
 * How much of a post is an AI's, in four plain steps (Casey, 2026-12-06), from the toolkit's
 * five proportions: a blend counts as some, the way it reads.
 */
export const AI_LEVELS = {
	none: { name: 'No AI', codes: ['Eh'] },
	some: { name: 'Some AI', codes: ['Ph', 'HAb'] },
	mostly: { name: 'Mostly AI', codes: ['PAI'] },
	slop: { name: 'AI Slop', codes: ['EAI'] }
} as const;
export type AiLevel = keyof typeof AI_LEVELS;

/** The step a statement, or a proportion's abbreviation, falls on; nothing when it states no proportion. */
export function aiLevel(value: unknown): AiLevel | undefined {
	const code = typeof value === 'string' && !value.trim().startsWith('AIA') ? value : attributionParts(value)?.proportion;
	return (Object.keys(AI_LEVELS) as AiLevel[]).find((level) => (AI_LEVELS[level].codes as readonly string[]).includes(code ?? ''));
}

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

/**
 * The parts of a statement, as the AI Attribution Toolkit's form has them
 * (aiattribution.github.io/create-attribution). Every part is optional.
 */
export interface AttributionParts {
	/** `EAI`, `PAI`, `HAb`, `Ph` or `Eh`. */
	proportion?: string;
	/** Any of `Se`, `Ce`, `Nc`. */
	contributions: string[];
	/** `Hin`, `Ain` or both. */
	initiatives: string[];
	/** `R` or `Nr`. */
	review?: string;
	/** The model or application, as written. */
	model?: string;
}
export const ATTRIBUTION_CHOICES = {
	proportion: PROPORTIONS,
	contributions: [['Se', 'Stylistic edits'], ['Ce', 'Content edits'], ['Nc', 'New content']],
	initiative: [['Hin', 'Human-initiated'], ['Ain', 'AI-initiated']],
	review: [['R', 'Reviewed'], ['Nr', 'No human review']]
} satisfies Record<string, [code: string, name: string][]>;
const NAMES: Record<string, string> = Object.fromEntries(Object.values(ATTRIBUTION_CHOICES).flat());
const CODE = /EAI|PAI|HAb|Ph|Eh|Se|Ce|Nc|Hin|Ain|Nr|R/g;
const CODES = /^(?:EAI|PAI|HAb|Ph|Eh|Se|Ce|Nc|Hin|Ain|Nr|R)+$/;
const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);

/** A written statement taken apart; nothing for a value that isn't one. */
export function attributionParts(value: unknown): AttributionParts | undefined {
	const short = first(value);
	if (typeof short !== 'string' || !/^AIA\s+\S/.test(short.trim())) return undefined;
	const words = short.trim().split(/\s+/).slice(1);
	if (/^v\d/.test(words.at(-1) ?? '')) words.pop();
	const parts: AttributionParts = { contributions: [], initiatives: [] };
	const has = (group: keyof typeof ATTRIBUTION_CHOICES, code: string) => ATTRIBUTION_CHOICES[group].some(([known]) => known === code);
	// The toolkit writes the parts of one question as one word ("SeCe", "HinAin"); apart is read too.
	while (words.length && CODES.test(words[0])) {
		for (const code of words.shift()!.match(CODE)!) {
			if (has('proportion', code)) parts.proportion = code;
			else if (has('contributions', code)) parts.contributions.push(code);
			else if (has('initiative', code)) parts.initiatives.push(code);
			else parts.review = code;
		}
	}
	if (words.length) parts.model = words.join(' ');
	return parts;
}

/** The abbreviated statement for these parts, in the toolkit's order; empty when none is chosen. */
export function attributionStatement(parts: AttributionParts): string {
	const joined = (group: 'contributions' | 'initiative', chosen: string[]) => ATTRIBUTION_CHOICES[group].map(([code]) => code).filter(code => chosen.includes(code)).join('');
	const codes = [parts.proportion, joined('contributions', parts.contributions), joined('initiative', parts.initiatives), parts.review, parts.model?.trim().replace(/\s+/g, ' ')].filter(Boolean);
	return codes.length ? ['AIA', ...codes, VERSION].join(' ') : '';
}

/** The statement as one hashtag, its codes joined with underscores and no model: "#AIA_Ph_SeCe_Hin_R". */
export function attributionTag(value: unknown): string {
	const words = attributionStatement({ ...(attributionParts(value) ?? { contributions: [], initiatives: [] }), model: undefined }).split(' ').slice(0, -1);
	return words.length ? `#${words.join('_')}` : '';
}

/** A statement's component abbreviations in order, for its icons and its words. */
export function attributionCodes(parts: AttributionParts): string[] {
	return [parts.proportion, ...parts.contributions, ...parts.initiatives, parts.review].filter((code): code is string => !!code);
}

/** What a component's abbreviation stands for ("Ph": "Primarily human"). */
export const attributionName = (code: string) => NAMES[code] ?? code;

/**
 * A statement written by hand once more of the post is marked as an AI's: how much and which
 * models follow the marks, everything else said stays. The share never goes down, since a
 * statement can count what marks don't show, such as editing. Empty stays empty: such a post's
 * statement comes from its marks anyway.
 */
export function attributionWithMarks(stated: string, html: string): string {
	const parts = attributionParts(stated);
	const found = authorship(html);
	const marked = attributionParts(attribution(found)?.short);
	if (!parts || !marked) return stated;
	// The proportions are listed from the most to the least.
	const rank = (code?: string) => PROPORTIONS.findIndex(([known]) => known === code);
	const named = parts.model?.split(/,\s*/) ?? [];
	return attributionStatement({
		proportion: !parts.proportion || rank(marked.proportion) < rank(parts.proportion) ? marked.proportion : parts.proportion,
		contributions: [...new Set([...parts.contributions, 'Nc'])],
		initiatives: parts.initiatives.length ? parts.initiatives : ['Hin'],
		review: parts.review ?? 'R',
		model: [...named, ...found.by.filter(by => !named.includes(by))].join(', ')
	});
}

/** A statement written by hand (the `ai-attribution` property), with its words where it can be read. */
export function statedAttribution(value: unknown): Attribution | undefined {
	const parts = attributionParts(value);
	if (!parts) return undefined;
	const short = String(first(value)).trim().replace(/\s+/g, ' ');
	const version = short.split(' ').at(-1)!.match(/^v\d.*/)?.[0] ?? '';
	const codes = attributionCodes(parts).map(code => NAMES[code]);
	return { short, full: `AIA ${[...codes, [parts.model, version].filter(Boolean).join(' ')].filter(Boolean).join(', ')}` };
}

/**
 * The warning a social copy of the post goes out under, in the words of its AI label: "Some AI",
 * "Mostly AI" or "AI Slop", from the statement written on the post, else the one its marks give.
 * Nothing for a post that is all the writer's.
 */
export function aiWarning(html: string, stated?: unknown): string | undefined {
	const level = aiLevel(postAttribution(html, stated)?.short);
	return level && level !== 'none' ? AI_LEVELS[level].name : undefined;
}

/**
 * A statement's AI label in words, for where the sign can't be drawn (a feed reader):
 * "Some AI: Anthropic · Claude Fable 5.2". Nothing for a statement with no proportion.
 */
export function aiLabelText(statement: unknown): string {
	const level = aiLevel(attributionParts(statement)?.proportion);
	if (!level) return '';
	const models = (attributionParts(statement)?.model ?? '').split(/,\s*/).filter(Boolean).map(aiLabel);
	return [AI_LEVELS[level].name, models.join(', ')].filter(Boolean).join(': ');
}

/** A post's statement: the one written on it, else the one its marks give. */
export function postAttribution(html: string, stated?: unknown): Attribution | undefined {
	return statedAttribution(stated) ?? attribution(authorship(html));
}

/**
 * The W3C AI Content Disclosure report's vocabulary
 * (https://www.w3.org/community/reports/ai-content-disclosure/CG-FINAL-ai-content-disclosure-20261009/):
 * `human-only` says no generative AI took part, `ai-assisted` that one did and a person read the
 * result before it was published, `ai-autonomous` that one did and nobody read it.
 */
export const AI_DISCLOSURE_URL = 'https://www.w3.org/community/reports/ai-content-disclosure/CG-FINAL-ai-content-disclosure-20261009/';
export const AI_DISCLOSURES = ['human-only', 'ai-assisted', 'ai-autonomous'] as const;
export type AiDisclosure = (typeof AI_DISCLOSURES)[number];
export interface Disclosure {
	value: AiDisclosure;
	/** `ai-model` and `ai-provider`, when the text names one model. */
	model?: string;
	provider?: string;
}

/** A value as the report reads it: the whole of it, whatever its case; nothing for any other. */
export function aiDisclosureValue(value: unknown): AiDisclosure | undefined {
	return typeof value === 'string' ? AI_DISCLOSURES.find((known) => known === value.toLowerCase()) : undefined;
}

/**
 * What a post discloses in the report's terms, from its statement, else from its marks. The
 * report asks two things: was an AI involved, and did a person read the result. So "Entirely
 * human" is `human-only`, a reviewed statement `ai-assisted` and an unreviewed one
 * `ai-autonomous`, however much of the text is an AI's. Marks alone are `ai-assisted`: Casey
 * reads what he posts. Nothing for a post with neither, and nothing for a statement that
 * leaves review unsaid, since both AI values assert it one way or the other.
 */
export function aiDisclosure(html: string, stated?: unknown): Disclosure | undefined {
	const parts = attributionParts(stated);
	const found = authorship(html);
	const named = (models: string[]): Pick<Disclosure, 'model' | 'provider'> =>
		models.length === 1 ? { model: models[0], ...(aiModel(models[0]) && { provider: aiModel(models[0])!.maker }) } : {};
	if (parts) {
		if (parts.proportion === 'Eh') return { value: 'human-only' };
		if (!parts.review) return undefined;
		return { value: parts.review === 'Nr' ? 'ai-autonomous' : 'ai-assisted', ...named(parts.model ? [parts.model] : found.by) };
	}
	return found.aiWords ? { value: 'ai-assisted', ...named(found.by) } : undefined;
}

/**
 * Rendered HTML with each `<ai>` run saying so in the report's attributes: `ai-disclosure`
 * (the run's own when it is written on the mark, else `value`), `ai-model` from `by`, and
 * `ai-provider` for a maker the site knows.
 */
export function discloseAi(html: string, value: Exclude<AiDisclosure, 'human-only'> = 'ai-assisted'): string {
	if (!html.includes('<ai')) return html;
	const tree = fromHtml(html, { fragment: true });
	(function walk(node: Nodes) {
		if (node.type === 'element' && node.tagName === 'ai') {
			const own = aiDisclosureValue(node.properties['ai-disclosure']);
			node.properties['ai-disclosure'] = own && own !== 'human-only' ? own : value;
			const by = typeof node.properties.by === 'string' ? node.properties.by.trim() : '';
			if (by) {
				node.properties['ai-model'] = by;
				const maker = aiModel(by)?.maker;
				if (maker) node.properties['ai-provider'] = maker;
			}
		}
		if ('children' in node) for (const child of node.children) walk(child);
	})(tree);
	return toHtml(tree);
}
