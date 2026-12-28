/**
 * The drafts hill chart, drawn as a messy middle: where each unpublished post stands on the way
 * from "had an idea", through a tangle of loops, to "send tweet". Casey sets the
 * places by hand; visitors see dots and, on hover, titles. Everything here is pure.
 */

/** A draft as the publishing side knows it. */
export interface HillDraft {
	/** `c:<id>` for a composer draft, `p:<path>` for a post marked draft in the content repository. */
	key: string;
	title: string;
	/** Where the owner edits it. Never sent to visitors. */
	href: string;
}

/** A draft with its place on the hill. The list's order is the owner's order. */
export interface HillItem extends HillDraft {
	/** 0 (just started) to 100 (done): how far along the scribble. */
	x: number;
	hidden: boolean;
}

/** All a visitor is given: a place and a title. No ids, addresses, kinds or dates. */
export interface HillDot {
	x: number;
	title: string;
}

export type HillAction =
	| { action: 'move'; key: string; x: number }
	| { action: 'hide' | 'show'; key: string }
	| { action: 'order'; keys: string[] };

const MAX_ITEMS = 200;
const MAX_TITLE = 80;
const MAX_KEY = 300;

export const clampX = (x: number): number => Math.round(Math.min(100, Math.max(0, Number.isFinite(x) ? x : 0)) * 10) / 10;

/** The box the messy middle is drawn in: four times as wide as it is high. */
export const MESS_W = 400;
export const MESS_H = 100;

/** The three stops along the way, in order. */
export const MESS_LABELS = ['Had an idea', 'No fucking idea what I was even trying to say', 'Send tweet'] as const;

const TAU = 2 * Math.PI;
const smooth = (from: number, to: number, t: number): number => {
	const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
	return u * u * (3 - 2 * u);
};

/**
 * The scribble, sampled densely in the box: a wobbly line out of the idea, a tangle of loops that
 * doubles back on itself (two wheels turning against each other at drifting speeds), then a clean
 * run to the end. Fixed, so a place always lands on the same spot.
 */
function scribble(samples = 2400): [number, number][] {
	const raw: [number, number][] = [];
	let slow = 0;
	let fast = 0;
	for (let i = 0; i <= samples; i++) {
		const s = i / samples;
		const mess = smooth(0.1, 0.24, s) * (1 - smooth(0.78, 0.9, s));
		const back = s > 0.2 && s < 0.8 ? Math.sin((TAU * (s - 0.2)) / 0.6) : 0;
		const cx = 6 + 388 * s - 55 * back;
		const cy = 58 - 18 * s + 1.5 * (1 - mess) * Math.sin(TAU * 11 * s) + mess * (12 * Math.sin(TAU * 1.7 * s + 0.8) + 6 * Math.sin(TAU * 4.6 * s + 2));
		slow += (TAU / samples) * (3 + 15 * mess);
		fast += (TAU / samples) * (3 + 40 * mess * (0.8 + 0.4 * Math.sin(TAU * 2.2 * s)) * (1 + 0.7 * Math.exp(-(((s - 0.5) / 0.09) ** 2))));
		const r1 = mess * (16 + 6 * Math.sin(TAU * 1.9 * s + 1));
		const r2 = mess * (9 + 5 * Math.sin(TAU * 3.3 * s + 2));
		raw.push([cx + 1.3 * (r1 * Math.sin(slow) - r2 * Math.sin(fast)), cy - r1 * Math.cos(slow) + r2 * Math.cos(fast)]);
	}
	const ys = raw.map(([, y]) => y);
	const low = Math.min(...ys);
	const high = Math.max(...ys);
	return raw.map(([x, y]) => [x, 8 + ((y - low) / (high - low)) * (MESS_H - 16)]);
}

let track: [number, number][] | undefined;
/**
 * The scribble at every tenth of a place (1001 points). The idea is the first tenth, the mess the
 * next eight, sending it the last tenth; within each, places are evenly spaced along the line, so
 * dragging moves at one speed.
 */
export function messTrack(): [number, number][] {
	if (track) return track;
	const raw = scribble(2400);
	const along = [0];
	for (let i = 1; i < raw.length; i++) along.push(along[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
	// Where the tangle starts and stops, as lengths along the line (the scribble's tenth and ninth tenths).
	const stops = [0, along[240], along[2160], along[2400]];
	const out: [number, number][] = [];
	let at = 0;
	for (let step = 0; step <= 1000; step++) {
		const stage = step <= 100 ? 0 : step < 900 ? 1 : 2;
		const [first, last] = [[0, 100], [100, 900], [900, 1000]][stage];
		const want = stops[stage] + ((step - first) / (last - first)) * (stops[stage + 1] - stops[stage]);
		while (at < raw.length - 2 && along[at + 1] < want) at++;
		const span = along[at + 1] - along[at] || 1;
		const t = Math.min(1, Math.max(0, (want - along[at]) / span));
		out.push([raw[at][0] + (raw[at + 1][0] - raw[at][0]) * t, raw[at][1] + (raw[at + 1][1] - raw[at][1]) * t]);
	}
	return (track = out);
}

/** Where a place (0 to 100) is drawn, in the box. */
export function messPoint(x: number): { x: number; y: number } {
	const [px, py] = messTrack()[Math.round(clampX(x) * 10)];
	return { x: px, y: py };
}

/** The scribble as an SVG path, scaled to a box of this size. */
export function messPath(width = MESS_W, height = MESS_H, every = 2): string {
	const points = messTrack().filter((_, index) => index % every === 0 || index === 1000);
	return points.map(([x, y], index) => `${index ? 'L' : 'M'}${((x / MESS_W) * width).toFixed(1)} ${((y / MESS_H) * height).toFixed(1)}`).join(' ');
}

/**
 * The place on the scribble a pointer at (px, py), in the box, most likely means. Where strands
 * cross, it keeps to the strand the dot is already on (`from`), so a drag winds through the loops;
 * a strand clearly nearer the pointer still wins, so a long pull can cut across the tangle.
 */
export function nearestPlace(px: number, py: number, from: number): number {
	const points = messTrack();
	let best = clampX(from);
	let cost = Infinity;
	points.forEach(([x, y], index) => {
		const place = index / 10;
		const here = Math.hypot(x - px, y - py) + 0.35 * Math.abs(place - from);
		if (here < cost) {
			cost = here;
			best = place;
		}
	});
	return clampX(best);
}

/** Which stretch a place is on: 0 the idea, 1 the mess, 2 sending it. */
export const messStage = (x: number): 0 | 1 | 2 => (x < 10 ? 0 : x > 90 ? 2 : 1);

export const composerDraftKey = (id: string): string => `c:${id}`;
export const contentDraftKey = (path: string): string => `p:${path}`;

const title = (value: unknown): string => {
	const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
	return text.length > MAX_TITLE ? `${text.slice(0, MAX_TITLE - 1)}…` : text || 'Untitled';
};
const key = (value: unknown): string | null => (typeof value === 'string' && /^[cp]:\S+$/.test(value) && value.length <= MAX_KEY ? value : null);
/** Only the site's own pages: an owner link is never somewhere else. */
const href = (value: unknown): string => (typeof value === 'string' && /^\/(?!\/)[^\s\\]*$/.test(value) && value.length <= 600 ? value : '/new/');

/** Reads stored or submitted items, dropping anything malformed. */
export function parseItems(value: unknown): HillItem[] {
	if (!Array.isArray(value)) return [];
	const seen = new Set<string>();
	const items: HillItem[] = [];
	for (const raw of value.slice(0, MAX_ITEMS)) {
		const id = key((raw as HillItem | null)?.key);
		if (!id || seen.has(id)) continue;
		seen.add(id);
		const one = raw as HillItem;
		items.push({ key: id, title: title(one.title), href: href(one.href), x: clampX(Number(one.x)), hidden: one.hidden === true });
	}
	return items;
}

/**
 * Brings the kept places up to date with the drafts that exist now. A new draft starts hidden,
 * at the foot of the hill, first in the list: nothing reaches visitors until Casey shows it. A draft that is gone (published or discarded) leaves,
 * unless the listing was incomplete, when what could not be checked is kept.
 */
export function mergeDrafts(items: HillItem[], drafts: HillDraft[], complete = true): HillItem[] {
	const found = new Map(parseItems(drafts.map((draft) => ({ ...draft, x: 0, hidden: true }))).map((draft) => [draft.key, draft]));
	const kept = items.flatMap((item) => {
		const now = found.get(item.key);
		found.delete(item.key);
		return now ? [{ ...item, title: now.title, href: now.href }] : complete ? [] : [item];
	});
	return [...found.values(), ...kept].slice(0, MAX_ITEMS);
}

export function applyHillAction(items: HillItem[], action: HillAction): HillItem[] {
	switch (action.action) {
		case 'move':
			return items.map((item) => (item.key === action.key ? { ...item, x: clampX(action.x) } : item));
		case 'hide':
		case 'show':
			return items.map((item) => (item.key === action.key ? { ...item, hidden: action.action === 'hide' } : item));
		case 'order': {
			const byKey = new Map(items.map((item) => [item.key, item]));
			const first = action.keys.flatMap((id) => {
				const item = byKey.get(id);
				byKey.delete(id);
				return item ? [item] : [];
			});
			// Anything the order left out keeps its place after what it named.
			return [...first, ...byKey.values()];
		}
	}
}

export function parseHillAction(body: unknown): HillAction | null {
	if (!body || typeof body !== 'object') return null;
	const raw = body as Record<string, unknown>;
	const id = key(raw.key);
	switch (raw.action) {
		case 'move':
			return id && typeof raw.x === 'number' && Number.isFinite(raw.x) ? { action: 'move', key: id, x: clampX(raw.x) } : null;
		case 'hide':
		case 'show':
			return id ? { action: raw.action, key: id } : null;
		case 'order': {
			if (!Array.isArray(raw.keys) || raw.keys.length > MAX_ITEMS) return null;
			const keys = raw.keys.map(key);
			return keys.every((one): one is string => !!one) ? { action: 'order', keys } : null;
		}
	}
	return null;
}

/** What anyone may see: the drafts not hidden, as places and titles, in the owner's order. */
export const publicDots = (items: HillItem[]): HillDot[] => items.filter((item) => !item.hidden).map((item) => ({ x: item.x, title: item.title }));

/** Moves one key a step up or down the list, for the menu and the keyboard. */
export function stepOrder(keys: string[], id: string, by: -1 | 1): string[] {
	const from = keys.indexOf(id);
	const to = from + by;
	if (from < 0 || to < 0 || to >= keys.length) return keys;
	const next = [...keys];
	[next[from], next[to]] = [next[to], next[from]];
	return next;
}

/** A dot's place in a pile: rows up from its spot on the line, columns along from it, and whether the pile it is in has more than one column. */
export interface PileSpot {
	level: number;
	column: number;
	crowded: boolean;
}

/**
 * Where each dot is drawn when several share a place, on a plot this many pixels wide. They stack
 * upward instead of covering each other, only as far as the room over that place (`headroom` is
 * what the chart keeps above the plot); after that the stack goes on in columns beside it, toward
 * the middle, so any number of dots stays inside the chart. `near` is how close, in the hill's
 * units, counts as one place; `pitch` is the pixels from one dot to the next, `dot` a dot's size.
 */
export function pileDots(xs: number[], width: number, { near = 4, pitch = 17, dot = 14, headroom = 28 } = {}): PileSpot[] {
	const scale = width / MESS_W;
	const taken: { x: number; y: number }[] = [];
	const spots: PileSpot[] = [];
	xs.forEach((place, index) => {
		const at = messPoint(place);
		const rows = Math.max(1, 1 + Math.floor((at.y * scale + headroom - dot / 2) / pitch));
		const toward = at.x > MESS_W * 0.55 ? -1 : 1;
		const columns = Math.max(1, Math.floor((toward > 0 ? MESS_W - at.x : at.x) * scale / pitch));
		const stacked = new Set(xs.slice(0, index).flatMap((other, i) => (Math.abs(other - place) < near && spots[i].column === 0 ? [spots[i].level] : [])));
		const point = (level: number, column: number) => ({ x: at.x * scale + toward * column * pitch, y: at.y * scale - level * pitch });
		const free = (level: number, column: number) => {
			if (column === 0 && stacked.has(level)) return false;
			const { x, y } = point(level, column);
			return taken.every((other) => Math.hypot(other.x - x, other.y - y) >= dot);
		};
		let spot = { level: 0, column: 0 };
		search: for (let column = 0; column < columns; column++) {
			for (let level = 0; level < rows; level++) {
				if (!free(level, column)) continue;
				spot = { level, column };
				break search;
			}
		}
		taken.push(point(spot.level, spot.column));
		spots.push({ ...spot, crowded: false });
	});
	return spots.map((spot, index) => ({ ...spot, crowded: spots.some((other, i) => other.column > 0 && (i === index || Math.abs(xs[i] - xs[index]) < near)) }));
}

/** Stand-in drafts for trying the owner's controls where sign-in is off (`?owner=demo`). */
export const demoHillItems = (): HillItem[] => [
	{ key: 'c:demo-1', title: 'Notes on keeping a wiki in public', href: '/new/article/', x: 22, hidden: false },
	{ key: 'p:/2026/11/28/changelog/', title: '2026-11-28 Changelog', href: '/new/', x: 71, hidden: false },
	{ key: 'c:demo-2', title: 'What wikis are for', href: '/new/note/', x: 46, hidden: false },
	{ key: 'c:demo-3', title: 'A reply about feeds', href: '/new/reply/', x: 90, hidden: false },
	{ key: 'c:demo-4', title: 'Untitled note', href: '/new/note/', x: 0, hidden: true }
];
