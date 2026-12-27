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

/** A post on the AI slop and friends page: its line in the list, how much of it is an AI's, which models it names and what it is about. */
export interface SlopItem extends IndexItem {
	/** None for a post that is only about AI and doesn't say how it was made. */
	level?: SlopLevel;
	/** Its subjects (`postAbout`): "AI", "Computer vision", "Algorithmic art". */
	about: string[];
	/** The models that wrote its words. */
	models: string[];
	/** The tools and methods what it shows was made with (`postUses`): "Markov", "Processing". */
	uses: string[];
}

/** Subjects known by an abbreviation, which stands for the name where there is little room. */
const ABBREVIATED: Record<string, string> = {
	'large language models': 'LLM',
	'small language models': 'SLM',
	'machine learning': 'ML',
	'computer vision': 'CV',
	'natural language processing': 'NLP'
};
/** A subject as a line in the list and a post say it: "NLP". */
export const subjectShort = (subject: string) => ABBREVIATED[subject.toLowerCase()] ?? subject;
/** A subject as its filter says it, with its abbreviation: "Natural language processing (NLP)". */
export const subjectName = (subject: string) => (subjectShort(subject) === subject ? subject : `${subject} (${subjectShort(subject)})`);

/** The choice for posts an AI had a hand in that don't say whose it was, or which model. */
export const UNNAMED = 'unnamed';

export interface SlopChoice {
	levels: SlopLevel[];
	/** Providers by name, in any case, and `UNNAMED`. */
	providers: string[];
	/** Models, tools and methods by name, in any case, and `UNNAMED`. */
	models: string[];
	/** Subjects, in any case. */
	about: string[];
}
/** The rows of names to choose from. */
export type ChoiceRow = 'providers' | 'models' | 'about';
/** An AI, or a tool or method, which has no provider. */
type Author = { provider?: string; model: string };

const fold = (name: string) => name.toLowerCase();
const has = (names: readonly string[], name = '') => !names.length || names.some((one) => fold(one) === fold(name));

/** Whose an AI is and which: "Claude Opus 5.5" is Anthropic's, and "Claude" alone names Anthropic but no model. */
export function slopAuthor(by: string): Required<Author> {
	const provider = aiProvider(by);
	if (!provider) return { provider: UNNAMED, model: by };
	const general = AI_MODELS.some(({ name, maker }) => fold(by) === fold(name) || fold(by) === fold(maker));
	return { provider, model: general ? UNNAMED : by };
}

/** The AIs a post answers to; none for a post with no AI in it, or one made by other machinery before there were any to name. */
function authorsOf(item: SlopItem): Author[] {
	if (item.models.length) return item.models.map(slopAuthor);
	return !item.level || item.level === 'none' || item.level === 'pre' || (item.date && item.date < AI_CUTOFF) ? [] : [{ provider: UNNAMED, model: UNNAMED }];
}

/** Everything a post was made with: its AIs, then other tools and methods. */
const madeWith = (item: SlopItem): Author[] => [...authorsOf(item), ...item.uses.map((model) => ({ model }))];

const hasLevel = (item: SlopItem, levels: readonly SlopLevel[]) => !levels.length || (!!item.level && levels.includes(item.level));
/** Whether one AI of a post's is of a provider and a model chosen: Claude beside GPT-5.5 isn't Anthropic's GPT-5.5. */
const hasAuthor = (item: SlopItem, providers: readonly string[], models: readonly string[]) =>
	(!providers.length && !models.length) || madeWith(item).some(({ provider, model }) => has(providers, provider) && has(models, model));

const isAbout = (item: SlopItem, about: readonly string[]) => !about.length || item.about.some((subject) => has(about, subject));

/** The posts that have a label of their own with the pre-AI ones among all the site's put in, newest first. */
export function withPreAi(stated: readonly SlopItem[], all: readonly IndexItem[]): SlopItem[] {
	const own = new Set(stated.map((item) => item.key));
	const pre = all.filter((item) => item.date && item.date < AI_CUTOFF && !own.has(item.key)).map((item): SlopItem => ({ ...item, level: 'pre', models: [], uses: [], about: [] }));
	return [...stated, ...pre].sort((a, b) => b.date.localeCompare(a.date));
}

/** The posts of any level chosen, by any provider and model chosen, about any subject chosen. */
export const filterSlop = (items: readonly SlopItem[], { levels, providers, models, about }: SlopChoice): SlopItem[] =>
	items.filter((item) => hasLevel(item, levels) && hasAuthor(item, providers, models) && isAbout(item, about));

/** Every level, from none to slop and then pre-AI, with its posts among the choices in the other rows. */
export const levelCounts = (items: readonly SlopItem[], choice: SlopChoice): [SlopLevel, number][] =>
	(Object.keys(SLOP_LEVELS) as SlopLevel[]).map((level) => [level, filterSlop(items, { ...choice, levels: [level] }).length]);

const NAMES: Record<ChoiceRow, (item: SlopItem) => string[]> = {
	providers: (item) => authorsOf(item).flatMap(({ provider }) => provider ?? []),
	models: (item) => madeWith(item).map(({ model }) => model),
	about: (item) => item.about
};

/**
 * Every provider, model or subject the posts name, most named first, tools and methods after models and
 * `UNNAMED` last, with its posts among the choices in the other rows. The order doesn't follow the choice, so chips keep their places.
 */
export function nameCounts(items: readonly SlopItem[], row: ChoiceRow, choice: SlopChoice): [string, number][] {
	const found = new Map<string, { name: string; all: number }>();
	const methods = new Set(row === 'models' ? items.flatMap((item) => item.uses.map(fold)) : []);
	for (const item of items) {
		const names = new Map(NAMES[row](item).map((name) => [fold(name), name]));
		for (const [key, name] of names) found.set(key, { name: found.get(key)?.name ?? name, all: (found.get(key)?.all ?? 0) + 1 });
	}
	const rank = (name: string) => (name === UNNAMED ? 2 : methods.has(fold(name)) ? 1 : 0);
	return [...found.values()]
		.sort((a, b) => rank(a.name) - rank(b.name) || b.all - a.all || a.name.localeCompare(b.name))
		.map(({ name }) => [name, filterSlop(items, { ...choice, [row]: [name] }).length]);
}

/** The choice an address holds; levels it misspells are passed over. */
export const readChoice = (params: URLSearchParams): SlopChoice => ({
	levels: params.getAll('level').filter((level): level is SlopLevel => Object.hasOwn(SLOP_LEVELS, level)),
	providers: params.getAll('provider'),
	models: params.getAll('model'),
	about: params.getAll('about')
});

/** The AI slop and friends page showing one level, where that level's labels lead. */
export const levelHref = (level: AiLevel) => `/posts/slop/?level=${level}`;
/** The same page showing one tool or method, where its labels lead. */
export const usesHref = (name: string) => `/posts/slop/?${new URLSearchParams({ model: name })}`;
/** The same page showing one subject, where its labels lead. */
export const aboutHref = (subject: string) => `/posts/slop/?${new URLSearchParams({ about: subject })}`;

/** Writes the choice into an address's query, leaving the rest of it. */
export function writeChoice(params: URLSearchParams, { levels, providers, models, about }: SlopChoice) {
	params.delete('level');
	params.delete('provider');
	params.delete('model');
	params.delete('about');
	for (const level of levels) params.append('level', level);
	for (const provider of providers) params.append('provider', provider);
	for (const model of models) params.append('model', model);
	for (const subject of about) params.append('about', subject);
}
