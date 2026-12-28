/**
 * The last search in this tab, so opening search again after following a result brings back the same
 * words, filters and place in the results. A result is a whole page load, so it is kept in the tab's
 * session storage, where a new tab starts without it.
 */
export interface SearchMemory {
	query: string;
	filters: Record<string, string[]>;
	/** The result at the top of the list, counted from nought, and how far its top is above the list's (negative) or below. */
	index: number;
	offset: number;
	/** Results showing all their passages, by address. */
	unfolded: string[];
}

const KEY = 'search:last';

const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
const amount = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
/** Only filters with something ticked. */
const ticked = (filters: unknown): Record<string, string[]> =>
	Object.fromEntries(Object.entries(filters && typeof filters === 'object' ? filters : {}).map(([name, values]) => [name, texts(values)] as const).filter(([, values]) => values.length));

/** Keeps a search, or forgets the last one when there is nothing in this one. */
export function rememberSearch(memory: SearchMemory, storage: Pick<Storage, 'setItem' | 'removeItem'> = sessionStorage): void {
	const filters = ticked(memory.filters);
	try {
		if (!memory.query.trim() && !Object.keys(filters).length) storage.removeItem(KEY);
		else storage.setItem(KEY, JSON.stringify({ ...memory, filters }));
	} catch {
		// Storage can be full or turned off; search just starts empty.
	}
}

export function lastSearch(storage: Pick<Storage, 'getItem'> = sessionStorage): SearchMemory | undefined {
	try {
		const saved = JSON.parse(storage.getItem(KEY) ?? 'null') as Partial<SearchMemory> | null;
		if (typeof saved?.query !== 'string') return undefined;
		return { query: saved.query, filters: ticked(saved.filters), index: Math.max(0, Math.trunc(amount(saved.index))), offset: amount(saved.offset), unfolded: texts(saved.unfolded) };
	} catch {
		return undefined;
	}
}
