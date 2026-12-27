import { aiProvider } from './ai-providers';
import { AI_LEVELS, AI_MODELS, type AiLevel } from './authorship';
import type { IndexItem } from './post-index';

/**
 * Slop Evader's cutoff (https://tegabrain.com/Slop-Evader): ChatGPT's first public release. A post
 * dated before it that states nothing is pre-AI by its date alone; nothing is written on the post.
 */
export const AI_CUTOFF = '2022-11-30';
export type SlopLevel = AiLevel | 'pre';
export const SLOP_LEVELS: Record<SlopLevel, string> = { none: AI_LEVELS.none.name, some: AI_LEVELS.some.name, mostly: AI_LEVELS.mostly.name, slop: AI_LEVELS.slop.name, pre: 'Pre-AI' };

/** A post on the slop levels page: its line in the list, how much of it is an AI's and which models it names. */
export interface SlopItem extends IndexItem {
	level: SlopLevel;
	models: string[];
}

/** The choice for posts an AI had a hand in that don't say whose it was, or which model. */
export const UNNAMED = 'unnamed';

export interface SlopChoice {
	levels: SlopLevel[];
	/** Providers by name, in any case, and `UNNAMED`. */
	providers: string[];
	/** Models by name without their provider's, in any case, and `UNNAMED`. */
	models: string[];
}
type Author = { provider: string; model: string };

const fold = (name: string) => name.toLowerCase();
const has = (names: readonly string[], name: string) => !names.length || names.some((one) => fold(one) === fold(name));

/** Whose an AI is and which: "OpenAI Codex" is OpenAI's Codex, and "Claude" alone names Anthropic but no model. */
export function slopAuthor(by: string): Author {
	const provider = aiProvider(by);
	if (!provider) return { provider: UNNAMED, model: by };
	const model = fold(by).startsWith(`${fold(provider)} `) ? by.slice(provider.length).trim() : by;
	const general = AI_MODELS.some(({ name, maker }) => fold(model) === fold(name) || fold(model) === fold(maker));
	return { provider, model: general ? UNNAMED : model };
}

/** The AIs a post answers to; none for a post with no AI in it. */
function authorsOf(item: SlopItem): Author[] {
	if (item.models.length) return item.models.map(slopAuthor);
	return item.level === 'none' || item.level === 'pre' ? [] : [{ provider: UNNAMED, model: UNNAMED }];
}

const hasLevel = (item: SlopItem, levels: readonly SlopLevel[]) => !levels.length || levels.includes(item.level);
/** Whether one AI of a post's is of a provider and a model chosen: Claude beside GPT-5.5 isn't Anthropic's GPT-5.5. */
const hasAuthor = (item: SlopItem, providers: readonly string[], models: readonly string[]) =>
	(!providers.length && !models.length) || authorsOf(item).some(({ provider, model }) => has(providers, provider) && has(models, model));

/** The posts that state a level with the pre-AI ones among all the site's put in, newest first. */
export function withPreAi(stated: readonly SlopItem[], all: readonly IndexItem[]): SlopItem[] {
	const own = new Set(stated.map((item) => item.key));
	const pre = all.filter((item) => item.date && item.date < AI_CUTOFF && !own.has(item.key)).map((item): SlopItem => ({ ...item, level: 'pre', models: [] }));
	return [...stated, ...pre].sort((a, b) => b.date.localeCompare(a.date));
}

/** The posts of any level chosen by any provider and model chosen. */
export const filterSlop = (items: readonly SlopItem[], { levels, providers, models }: SlopChoice): SlopItem[] =>
	items.filter((item) => hasLevel(item, levels) && hasAuthor(item, providers, models));

/** Every level, from none to slop and then pre-AI, with its posts among the providers and models chosen. */
export const levelCounts = (items: readonly SlopItem[], choice: SlopChoice): [SlopLevel, number][] =>
	(Object.keys(SLOP_LEVELS) as SlopLevel[]).map((level) => [level, filterSlop(items, { ...choice, levels: [level] }).length]);

/**
 * Every provider, or model, the posts name, most named first and `UNNAMED` last, with its posts
 * among the choices in the other rows. The order doesn't follow the choice, so chips keep their places.
 */
export function authorCounts(items: readonly SlopItem[], row: 'providers' | 'models', choice: SlopChoice): [string, number][] {
	const found = new Map<string, { name: string; all: number }>();
	for (const item of items) {
		const names = new Map(authorsOf(item).map((author) => author[row === 'providers' ? 'provider' : 'model']).map((name) => [fold(name), name]));
		for (const [key, name] of names) found.set(key, { name: found.get(key)?.name ?? name, all: (found.get(key)?.all ?? 0) + 1 });
	}
	return [...found.values()]
		.sort((a, b) => Number(a.name === UNNAMED) - Number(b.name === UNNAMED) || b.all - a.all || a.name.localeCompare(b.name))
		.map(({ name }) => [name, filterSlop(items, { ...choice, [row]: [name] }).length]);
}

/** The choice an address holds; levels it misspells are passed over. */
export const readChoice = (params: URLSearchParams): SlopChoice => ({
	levels: params.getAll('level').filter((level): level is SlopLevel => Object.hasOwn(SLOP_LEVELS, level)),
	providers: params.getAll('provider'),
	models: params.getAll('model')
});

/** The slop levels page showing one level, where that level's labels lead. */
export const levelHref = (level: AiLevel) => `/posts/slop/?level=${level}`;

/** Writes the choice into an address's query, leaving the rest of it. */
export function writeChoice(params: URLSearchParams, { levels, providers, models }: SlopChoice) {
	params.delete('level');
	params.delete('provider');
	params.delete('model');
	for (const level of levels) params.append('level', level);
	for (const provider of providers) params.append('provider', provider);
	for (const model of models) params.append('model', model);
}
