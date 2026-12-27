import type { Post } from './posts-types';
import { durationLabel } from './utils/post-details';

/**
 * What a post's structured properties say, as data the post components draw: an event's time and place,
 * an RSVP's answer, a checkin's venue, a read's book, a review's stars. One post can carry several (a note
 * with a location; a review with a location). The HTML renderers (`renderPostDetails`) still serve feeds and
 * syndication; pages draw these with `posts/PostFacts`.
 */

type Properties = Record<string, unknown[]>;

/** A web address that is safe to link to. */
export function safeHref(value: unknown): string | undefined {
	if (typeof value !== 'string') return;
	try {
		const url = new URL(value);
		return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? value : undefined;
	} catch {
		return;
	}
}

const inner = (value: unknown): Properties => {
	const p = value && typeof value === 'object' ? (value as { properties?: unknown }).properties : undefined;
	return p && typeof p === 'object' && !Array.isArray(p) ? (p as Properties) : {};
};
const one = (p: Properties, key: string): string => {
	const value = p[key]?.[0];
	if (typeof value === 'string' || typeof value === 'number') return String(value);
	if (value && typeof value === 'object' && 'value' in value) return String((value as { value: unknown }).value ?? '');
	return '';
};
const named = (value: unknown): string => (typeof value === 'string' ? value : one(inner(value), 'name'));

/** A host name without www, for a link that has no better name. */
export function siteName(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return url;
	}
}

/** A moment as written (`2026-12-16T13:00:00-06:00`): the clock time where it happens, not the reader's. */
export interface When {
	/** The value as stored, for `datetime`. */
	value: string;
	/** `Wed`, `Dec`, `16`, `2026`. */
	weekday: string;
	month: string;
	day: string;
	year: string;
	/** `1:00 PM`, or empty when only a date was given. */
	time: string;
	/** `UTC−6`, or empty when the value names no offset. */
	offset: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function when(value: string): When | undefined {
	const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/);
	if (!match) return;
	const [, year, month, day, hours, minutes, zone] = match;
	const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
	if (Number.isNaN(date.getTime())) return;
	let time = '';
	if (hours !== undefined) {
		const h = Number(hours);
		time = `${h % 12 || 12}:${minutes} ${h < 12 ? 'AM' : 'PM'}`;
	}
	let offset = '';
	if (zone === 'Z') offset = 'UTC';
	else if (zone) {
		const [, sign, hh, mm] = zone.match(/([+-])(\d{2}):?(\d{2})/)!;
		offset = `UTC${sign === '-' ? '−' : '+'}${Number(hh)}${mm !== '00' ? `:${mm}` : ''}`;
	}
	return { value, weekday: WEEKDAYS[date.getUTCDay()], month: MONTHS[date.getUTCMonth()], day: String(Number(day)), year, time, offset };
}

/** A place: a name and address (an h-card), or only coordinates (an h-geo). */
export interface Place {
	name?: string;
	url?: string;
	/** Street, town, region, country, in that order, each with its property name. */
	address: { key: string; value: string }[];
	latitude?: string;
	longitude?: string;
	/** A map of the coordinates, when there are some. */
	map?: string;
	note?: string;
}

export function place(value: unknown): Place | undefined {
	if (typeof value === 'string') {
		const geo = value.match(/^geo:([+-]?\d+(?:\.\d+)?),([+-]?\d+(?:\.\d+)?)/);
		if (geo) return withMap({ address: [], latitude: geo[1], longitude: geo[2] });
		const url = safeHref(value);
		return url ? { name: siteName(url), url, address: [] } : value.trim() ? { name: value.trim(), address: [] } : undefined;
	}
	const p = inner(value);
	return placeOf(p);
}

function placeOf(p: Properties): Place | undefined {
	const result: Place = {
		name: one(p, 'name') || undefined,
		url: safeHref(one(p, 'url')),
		address: ['street-address', 'locality', 'region', 'postal-code', 'country-name'].filter((key) => one(p, key)).map((key) => ({ key, value: one(p, key) })),
		latitude: one(p, 'latitude') || undefined,
		longitude: one(p, 'longitude') || undefined,
		note: one(p, 'note') || undefined
	};
	if (!result.name && !result.url && !result.address.length && !result.latitude) return;
	return withMap(result);
}

function withMap(p: Place): Place {
	const lat = Number(p.latitude), lon = Number(p.longitude);
	if (p.latitude && p.longitude && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) p.map = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`;
	else delete p.latitude, delete p.longitude;
	return p;
}

/** A cited work: a book, film, album, game, song or link. */
export interface Work {
	name: string;
	url?: string;
	authors: string[];
	photo?: string;
}

export function work(value: unknown): Work | undefined {
	if (typeof value === 'string') {
		const url = safeHref(value);
		return url ? { name: url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), url, authors: [] } : value ? { name: value, authors: [] } : undefined;
	}
	const p = inner(value);
	const url = safeHref(one(p, 'url'));
	const name = one(p, 'name') || (url ? url.replace(/^https?:\/\/(www\.)?/, '') : '') || one(p, 'uid');
	if (!name) return;
	const photo = safeHref(one(p, 'photo'));
	return { name, url, authors: (p.author ?? []).map(named).filter(Boolean), ...(photo ? { photo } : {}) };
}

export const RSVP_ANSWERS = { yes: 'Going', maybe: 'Maybe going', interested: 'Interested', no: 'Not going' } as const;
export type RsvpAnswer = keyof typeof RSVP_ANSWERS;
export const READ_STATUSES = { 'to-read': 'Want to read', reading: 'Reading', finished: 'Finished reading' } as const;
/** Each consumed thing's property, and the verb said of it. */
export const CITE_VERBS = { 'read-of': 'Read', 'watch-of': 'Watched', 'listen-of': 'Listened to', 'play-of': 'Played', 'jam-of': 'Jamming to' } as const;
export type CiteProperty = keyof typeof CITE_VERBS;

export interface Leg {
	transit?: string;
	operator?: string;
	number?: string;
	origin: string;
	destination: string;
	departure?: When;
	arrival?: When;
}

export type PostFact =
	| { kind: 'event'; start?: When; end?: When; place?: Place; links: { label: string; url: string; property: string }[] }
	| { kind: 'rsvp'; answer: string; label: string; event?: { url: string; name: string; site: string } }
	| { kind: 'place'; property: 'checkin' | 'location' | 'root'; verb?: string; place: Place }
	| { kind: 'cite'; property: CiteProperty; verb: string; status?: string; work: Work }
	| { kind: 'review'; item?: Work; rating?: number; best: number; worst: number }
	| { kind: 'recipe'; yield?: string; duration?: { value: string; label: string }; ingredients: string[] }
	| { kind: 'itinerary'; legs: Leg[] }
	| { kind: 'exercise'; activity?: string; distance?: string; duration?: { value: string; label: string } }
	| { kind: 'food'; property: 'ate' | 'drank'; verb: string; name: string }
	| { kind: 'collection'; items: Work[] }
	| { kind: 'collected'; items: Work[] }
	| { kind: 'issue'; repository: { url: string; name: string } };

const replyTarget = (post: Post) => safeHref(post.inReplyTo) ?? safeHref(one(post.properties ?? {}, 'in-reply-to'));

/** An address without its fragment or trailing slash, for comparing links. */
const bare = (url: string) => url.replace(/#.*$/, '').replace(/\/$/, '');

/** A Markdown or HTML link in the post's own words to `url`, and the words it is written over. */
function linkText(content: string, url: string): string | undefined {
	for (const match of content.matchAll(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
		const href = match[2] ?? match[3], words = (match[1] ?? match[4] ?? '').replace(/<[^>]*>/g, '').trim();
		if (words && bare(href.replace(/&amp;/g, '&')) === bare(url)) return words;
	}
}

/** The event an RSVP answers, named by its saved card, else by the post's own link to it, else by its site. */
function rsvpEvent(post: Post, url: string) {
	const preview = post.linkPreviews?.find((card) => bare(card.url) === bare(url));
	const snapshot = post.socialSnapshots?.find((saved) => bare(saved.url) === bare(url));
	const name = preview?.title || linkText(post.content, url) || snapshot?.preview?.title || '';
	return { url, name: name || siteName(url), site: siteName(url) };
}

/** The repository an issue is filed on: `owner/name` for a GitHub address. */
function repository(url: string) {
	const github = url.match(/^https:\/\/github\.com\/([^/]+\/[^/#?]+)/);
	return { url, name: github ? github[1] : url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') };
}

export function postFacts(post: Post): PostFact[] {
	const p = post.properties ?? {};
	const facts: PostFact[] = [];
	const reply = replyTarget(post);

	if (post.type === 'rsvp' || p.rsvp) {
		const answer = one(p, 'rsvp');
		if (answer) facts.push({ kind: 'rsvp', answer, label: RSVP_ANSWERS[answer as RsvpAnswer] ?? answer, event: reply ? rsvpEvent(post, reply) : undefined });
	}
	if (post.type === 'issue' && reply) facts.push({ kind: 'issue', repository: repository(reply) });

	if (post.type === 'event' || post.microformatType === 'h-event') {
		const links = [['slides', 'Slides'], ['video-link', 'Video']].flatMap(([property, label]) => (p[property] ?? []).map(safeHref).filter((url): url is string => !!url).map((url) => ({ label, url, property: `u-${property}` })));
		facts.push({ kind: 'event', start: when(one(p, 'start')), end: when(one(p, 'end')), place: (p.location ?? []).map(place).find(Boolean), links });
	}

	for (const value of p.checkin ?? []) {
		const spot = place(value);
		if (spot) facts.push({ kind: 'place', property: 'checkin', verb: 'Checked in at', place: spot });
	}
	if (post.microformatType === 'h-card') {
		const spot = placeOf(p);
		if (spot) facts.push({ kind: 'place', property: 'root', place: { ...spot, name: undefined } });
	}

	for (const [property, verb] of Object.entries(CITE_VERBS) as [CiteProperty, string][]) for (const value of p[property] ?? []) {
		const cited = work(value);
		const status = property === 'read-of' ? READ_STATUSES[one(p, 'read-status') as keyof typeof READ_STATUSES] : undefined;
		if (cited) facts.push({ kind: 'cite', property, verb: status ?? verb, status: status ? one(p, 'read-status') : undefined, work: cited });
	}

	if (post.type === 'review' || post.microformatType === 'h-review') {
		const rating = Number(one(p, 'rating'));
		facts.push({ kind: 'review', item: (p.item ?? []).map(work).find(Boolean), rating: Number.isFinite(rating) && rating > 0 ? rating : undefined, best: Number(one(p, 'best')) || 5, worst: Number(one(p, 'worst')) || 1 });
	}

	if (post.microformatType === 'h-recipe' || post.type === 'recipe') {
		const duration = one(p, 'duration');
		facts.push({ kind: 'recipe', yield: one(p, 'yield') || undefined, duration: duration ? { value: duration, label: durationLabel(duration) } : undefined, ingredients: (p.ingredient ?? []).map((value) => String(value)).filter(Boolean) });
	}

	const legs = (p.itinerary ?? []).map((value): Leg => {
		const leg = inner(value);
		return {
			transit: one(leg, 'transit-type') || undefined, operator: one(leg, 'operator') || undefined, number: one(leg, 'number') || undefined,
			origin: one(leg, 'origin'), destination: one(leg, 'destination'), departure: when(one(leg, 'departure')), arrival: when(one(leg, 'arrival'))
		};
	}).filter((leg) => leg.origin || leg.destination);
	if (legs.length) facts.push({ kind: 'itinerary', legs });

	for (const value of p.exercise ?? []) {
		const workout = inner(value), duration = one(workout, 'duration'), activity = one(workout, 'activity');
		facts.push({ kind: 'exercise', activity: activity ? activity.charAt(0).toUpperCase() + activity.slice(1) : undefined, distance: one(workout, 'distance') || undefined, duration: duration ? { value: duration, label: durationLabel(duration) } : undefined });
	}

	for (const [property, verb] of [['ate', 'Ate'], ['drank', 'Drank']] as const) for (const value of p[property] ?? []) {
		const name = named(value);
		if (name) facts.push({ kind: 'food', property, verb, name });
	}

	if (p.children?.length) facts.push({ kind: 'collection', items: p.children.slice(0, 500).map(work).filter((item): item is Work => !!item).map((item) => (item.url && !item.photo && post.childPictures?.[item.url] ? { ...item, photo: post.childPictures[item.url] } : item)) });
	const collected = (p['collected-in'] ?? []).map(work).filter((item): item is Work => !!item);
	if (collected.length) facts.push({ kind: 'collected', items: collected });

	// Any other post can say where it was written; an event's place is part of the event.
	if (post.type !== 'event' && post.microformatType !== 'h-event') for (const value of p.location ?? []) {
		const spot = place(value);
		if (spot) facts.push({ kind: 'place', property: 'location', place: spot });
	}
	return facts;
}

/**
 * The words a post is called by where it has no title of its own: the browser tab, a line in a list.
 * "Going to Radical Approaches…", "Checked in at Hungry Ghost", "Finished reading Piranesi".
 */
export function postHeadline(post: Post): string | undefined {
	if (post.title) return post.title;
	for (const fact of postFacts(post)) {
		if (fact.kind === 'rsvp' && fact.event) return `${fact.label} to ${fact.event.name}`.replace(/^Interested to/, 'Interested in');
		if (fact.kind === 'place' && fact.property === 'checkin' && fact.place.name) return `Checked in at ${fact.place.name}`;
		if (fact.kind === 'cite') return `${fact.verb} ${fact.work.name}`;
		if (fact.kind === 'review' && fact.item) return `Review of ${fact.item.name}`;
		if (fact.kind === 'exercise' && fact.activity) return [fact.activity, fact.distance].filter(Boolean).join(', ');
		if (fact.kind === 'food') return `${fact.verb} ${fact.name}`;
		if (fact.kind === 'itinerary') return `${fact.legs[0].origin} to ${fact.legs.at(-1)!.destination}`;
	}
}
