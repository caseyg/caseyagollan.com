/**
 * Casey's own order of drafts, the one the Otso apps keep on the drafts hub (otso-run/otso,
 * `DraftOrder.kt`, `DraftOrder.swift`): each draft has a position, a number of milliseconds, and
 * the highest goes first. A draft that was never moved sits where it was made. Moving a draft
 * gives it a position between its new neighbours' and changes nothing else, so two devices moving
 * different drafts at once both keep their move. Same numbers as the apps, so every device agrees.
 */

export interface Place { id: string; position: number }

const STEP = 1_000;
/** Neighbours closer than this have no safe room between them: the drafts around are spread out too. */
const CLOSE = 0.01;

/** Top first. Drafts at the same position keep one order everywhere, by id. */
export function sortedPlaces(places: readonly Place[]): Place[] {
	return [...places].sort((a, b) => b.position - a.position || compareIds(a.id, b.id));
}

const compareIds = (a: string, b: string) => {
	const x = a.toUpperCase(), y = b.toUpperCase();
	return x < y ? -1 : x > y ? 1 : 0;
};

/**
 * The new positions that put draft `id` right below `above`, or right above `below` when nothing
 * is above it. The two are its neighbours as the list shows them, which may leave drafts out (a
 * filter or a search). Nearly always one position; more when drafts sit too close to fit one between.
 */
export function moving(id: string, above: string | undefined, below: string | undefined, places: readonly Place[], now = Date.now()): Record<string, number> {
	const rest = sortedPlaces(places).filter((place) => place.id !== id);
	const after = above === undefined ? -1 : rest.findIndex((place) => place.id === above);
	const at = after >= 0 ? after + 1 : below === undefined ? -1 : rest.findIndex((place) => place.id === below);
	if (at < 0) return {};
	const up = rest[at - 1]?.position;
	const down = rest[at]?.position;
	if (up === undefined) return { [id]: Math.max(now, down! + 1) };
	if (down === undefined) return { [id]: up - STEP };
	if (up - down > CLOSE) return { [id]: (up + down) / 2 };
	return spread(id, at, rest);
}

/** Takes in drafts around place `at` until there is room for all of them, then spaces them evenly. */
function spread(id: string, at: number, rest: Place[]): Record<string, number> {
	let from = at, to = at;
	for (;;) {
		if (from > 0) from--;
		if (to < rest.length) to++;
		const ids = [...rest.slice(from, at).map((place) => place.id), id, ...rest.slice(at, to).map((place) => place.id)];
		const up = rest[from - 1]?.position;
		const down = rest[to]?.position;
		const bottom = down ?? ((up ?? rest[0]!.position) - STEP * (ids.length + 1));
		const top = up ?? Math.max(rest[0]!.position, bottom + STEP * (ids.length + 1));
		const step = (top - bottom) / (ids.length + 1);
		if (step >= 1) return Object.fromEntries(ids.map((each, i) => [each, top - step * (i + 1)]));
	}
}
