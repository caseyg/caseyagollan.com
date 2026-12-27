import { cleanTag } from './tag-list';

/** Where a series stands in the lists of series: in sight, behind "Show more" on /tags, or in none of them. */
export type SeriesPlacing = 'shown' | 'more' | 'hidden';

/**
 * How Casey arranged the series on `/tags/edit`: lower-case tags in order, by where each stands.
 * Kept in the tag file's front matter as `series`. A series in none of the lists is new, and is
 * shown after the others.
 */
export type SeriesPlaces = Record<SeriesPlacing, string[]>;

export const SERIES_PLACINGS: SeriesPlacing[] = ['shown', 'more', 'hidden'];

const MAX_SERIES = 500;

/** Places from anywhere (a request, a saved file), made safe, each series once; undefined when none were given. */
export function cleanSeriesPlaces(value: unknown): SeriesPlaces | undefined {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return;
	const raw = value as Record<string, unknown>;
	const seen = new Set<string>();
	const list = (placing: SeriesPlacing) =>
		(Array.isArray(raw[placing]) ? (raw[placing] as unknown[]).slice(0, MAX_SERIES) : []).flatMap((one) => {
			const key = typeof one === 'string' || typeof one === 'number' ? cleanTag(String(one)).toLowerCase() : '';
			if (!key || seen.has(key)) return [];
			seen.add(key);
			return [key];
		});
	return { shown: list('shown'), more: list('more'), hidden: list('hidden') };
}

/** The series in Casey's order, each with where it stands: those shown, then those behind "Show more", then the hidden. */
export function arrangeSeries<T extends { key: string }>(series: readonly T[], places: SeriesPlaces | undefined): (T & { placing: SeriesPlacing })[] {
	const rank = new Map(SERIES_PLACINGS.flatMap((placing) => (places?.[placing] ?? []).map((key, index) => [key, { placing, index }] as const)));
	const placed = series.map((one) => ({ one, ...(rank.get(one.key) ?? { placing: 'shown' as const, index: Infinity }) }));
	return SERIES_PLACINGS.flatMap((placing) =>
		placed
			.filter((row) => row.placing === placing)
			// Two new ones are both at Infinity, whose difference is NaN: they stay as they came.
			.sort((a, b) => (a.index === b.index ? 0 : a.index - b.index))
			.map(({ one }) => ({ ...one, placing }))
	);
}

/** The places after an edit that showed only some of the series: the rest keep theirs, after those arranged. */
export function withPlaces(before: SeriesPlaces | undefined, arranged: SeriesPlaces): SeriesPlaces {
	const moved = new Set(SERIES_PLACINGS.flatMap((placing) => arranged[placing]));
	const list = (placing: SeriesPlacing) => [...arranged[placing], ...(before?.[placing] ?? []).filter((key) => !moved.has(key))];
	return { shown: list('shown'), more: list('more'), hidden: list('hidden') };
}

/** The places with the series in the order given, each still shown, behind "Show more" or hidden as it was. One with no place yet is shown. */
export function placesInOrder(places: SeriesPlaces | undefined, order: readonly string[]): SeriesPlaces {
	const placed = new Map(SERIES_PLACINGS.flatMap((placing) => (places?.[placing] ?? []).map((key) => [key, placing] as const)));
	const list = (placing: SeriesPlacing) => order.filter((key) => (placed.get(key) ?? 'shown') === placing);
	return withPlaces(places, { shown: list('shown'), more: list('more'), hidden: list('hidden') });
}

/** The places with a tag renamed; merged into a series that has a place, it takes that one's. */
export function renameInPlaces(places: SeriesPlaces | undefined, from: string, to: string): SeriesPlaces | undefined {
	if (!places) return;
	const has = SERIES_PLACINGS.some((placing) => places[placing].includes(to));
	const list = (placing: SeriesPlacing) => places[placing].flatMap((key) => (key !== from ? [key] : has ? [] : [to]));
	return { shown: list('shown'), more: list('more'), hidden: list('hidden') };
}
