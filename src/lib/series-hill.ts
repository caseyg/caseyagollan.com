import { refFromHillKey, sameRef, type OutlineLine } from './tag-outline';
import { formatRelativeDate } from './utils/formatDate';
import { ownerHint } from './owner';

/** How far along each of a series' drafts is on the hill chart, by `sameRef`: only drafts shown there. */
export type HillPlaces = Map<string, number>;

/** What a series' hill tells a page: its drafts' places, and for the signed-in owner where each draft is edited. */
export interface SeriesHill {
	places: HillPlaces;
	/** Editors' addresses by `sameRef`; empty for visitors. */
	edits: Map<string, string>;
}

const asked = new Map<string, Promise<SeriesHill>>();

/** A series' hill, asked once a page for each tag. Never throws: no hill is no places. */
export function seriesHill(tag: string, fetcher: typeof fetch = fetch): Promise<SeriesHill> {
	const key = tag.toLowerCase();
	let hill = asked.get(key);
	if (!hill) {
		// The owner's answer is private; a different address keeps it apart from the cached public one.
		const owner = typeof document !== 'undefined' && ownerHint();
		hill = fetcher(`/api/drafts/hill?tag=${encodeURIComponent(tag)}${owner ? '&owner' : ''}`, { credentials: 'same-origin', ...(owner ? { cache: 'no-store' as const } : {}) })
			.then((response) => (response.ok ? response.json() : {}))
			.then((data: { dots?: { x: number; ref?: string }[]; items?: { key: string; x: number; hidden: boolean; href?: string }[] }) => {
				const items = (data.items ?? []).map((item) => ({ ...item, ref: refFromHillKey(item.key) })).filter((item) => item.ref);
				const shown = data.items ? items.filter((item) => !item.hidden) : (data.dots ?? []);
				return {
					places: new Map(shown.filter((dot) => dot.ref).map((dot) => [sameRef(dot.ref!), Math.round(dot.x)])),
					edits: new Map(items.filter((item) => item.href).map((item) => [sameRef(item.ref), item.href!]))
				};
			})
			.catch(() => ({ places: new Map(), edits: new Map() }));
		asked.set(key, hill);
	}
	return hill;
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
