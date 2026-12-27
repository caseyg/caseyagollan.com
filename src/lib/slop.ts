import { AI_LEVELS, type AiLevel } from './authorship';
import type { IndexItem } from './post-index';

/** A post on the slop levels page: its line in the list, how much of it is an AI's and which models it names. */
export interface SlopItem extends IndexItem {
	level: AiLevel;
	models: string[];
}

/** The choice for posts an AI had a hand in that don't say which. */
export const UNNAMED = 'unnamed';

export interface SlopChoice {
	levels: AiLevel[];
	/** Models by name, in any case, and `UNNAMED`. */
	models: string[];
}

const fold = (model: string) => model.toLowerCase();

/** The model choices a post answers to; none for a post with no AI in it. */
function modelsOf(item: SlopItem): string[] {
	if (item.models.length) return item.models;
	return item.level === 'none' ? [] : [UNNAMED];
}

const hasLevel = (item: SlopItem, levels: readonly AiLevel[]) => !levels.length || levels.includes(item.level);
function hasModel(item: SlopItem, models: readonly string[]): boolean {
	if (!models.length) return true;
	const own = new Set(modelsOf(item).map(fold));
	return models.some((model) => own.has(fold(model)));
}

/** The posts of any level chosen that name any model chosen. */
export const filterSlop = (items: readonly SlopItem[], { levels, models }: SlopChoice): SlopItem[] =>
	items.filter((item) => hasLevel(item, levels) && hasModel(item, models));

/** Every level, from none to slop, with its posts among the models chosen. */
export const levelCounts = (items: readonly SlopItem[], models: readonly string[] = []): [AiLevel, number][] =>
	(Object.keys(AI_LEVELS) as AiLevel[]).map((level) => [level, items.filter((item) => item.level === level && hasModel(item, models)).length]);

/**
 * Every model the posts name, most named first and `UNNAMED` last, with its posts among the
 * levels chosen. The order doesn't follow the choice, so chips keep their places.
 */
export function modelCounts(items: readonly SlopItem[], levels: readonly AiLevel[] = []): [string, number][] {
	const found = new Map<string, { name: string; all: number; shown: number }>();
	for (const item of items) for (const name of modelsOf(item)) {
		const model = found.get(fold(name)) ?? { name, all: 0, shown: 0 };
		model.all++;
		if (hasLevel(item, levels)) model.shown++;
		found.set(fold(name), model);
	}
	return [...found.values()]
		.sort((a, b) => Number(a.name === UNNAMED) - Number(b.name === UNNAMED) || b.all - a.all || a.name.localeCompare(b.name))
		.map(({ name, shown }) => [name, shown]);
}

/** The choice an address holds; levels it misspells are passed over. */
export const readChoice = (params: URLSearchParams): SlopChoice => ({
	levels: params.getAll('level').filter((level): level is AiLevel => Object.hasOwn(AI_LEVELS, level)),
	models: params.getAll('model')
});

/** The slop levels page showing one level, where that level's labels lead. */
export const levelHref = (level: AiLevel) => `/posts/slop/?level=${level}`;

/** Writes the choice into an address's query, leaving the rest of it. */
export function writeChoice(params: URLSearchParams, { levels, models }: SlopChoice) {
	params.delete('level');
	params.delete('model');
	for (const level of levels) params.append('level', level);
	for (const model of models) params.append('model', model);
}
