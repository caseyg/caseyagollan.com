import { refFromHillKey, sameRef, type OutlineLine } from './tag-outline';
import { formatRelativeDate } from './utils/formatDate';

/** How far along each of a series' drafts is on the hill chart, by `sameRef`: only drafts shown there. */
export type HillPlaces = Map<string, number>;

const asked = new Map<string, Promise<HillPlaces>>();

/** A series' drafts' places on the hill, asked once a page for each tag. Never throws: no hill is no places. */
export function seriesHillPlaces(tag: string, fetcher: typeof fetch = fetch): Promise<HillPlaces> {
	const key = tag.toLowerCase();
	let places = asked.get(key);
	if (!places) {
		places = fetcher(`/api/drafts/hill?tag=${encodeURIComponent(tag)}`, { credentials: 'same-origin' })
			.then((response) => (response.ok ? response.json() : {}))
			.then((data: { dots?: { x: number; ref?: string }[]; items?: { key: string; x: number; hidden: boolean }[] }) => {
				const shown = data.items ? data.items.filter((item) => !item.hidden).map((item) => ({ x: item.x, ref: refFromHillKey(item.key) })) : (data.dots ?? []);
				return new Map(shown.filter((dot) => dot.ref).map((dot) => [sameRef(dot.ref!), Math.round(dot.x)]));
			})
			.catch(() => new Map());
		asked.set(key, places);
	}
	return places;
}

/** A line's note: a draft's "WIP", with how far along when the hill shows it; a published post's date, relative to `now`. */
export function seriesLineNote(line: OutlineLine, places: HillPlaces | undefined, now: Date | undefined): string | undefined {
	if (line.related || line.ref.startsWith('/tags/')) return undefined;
	if (line.draft) {
		const x = places?.get(sameRef(line.ref));
		return x === undefined ? 'WIP' : `WIP ${x}%`;
	}
	return line.published && now ? formatRelativeDate(line.published, now) : undefined;
}

/** Whether any line is a draft, so a series' hill is worth asking for. */
export const hasDrafts = (lines: OutlineLine[]) => lines.some((line) => line.draft && !line.related);
