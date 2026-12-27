/**
 * The site's records on Casey's AT Protocol repository (the Bluesky account caseyagollan.com).
 *
 * - One `site.standard.publication` (Standard.site, https://standard.site) for the site, and one
 *   `site.standard.document` per public article, pointing back at its page here.
 * - One `community.lexicon.bookmarks.bookmark` per public bookmark post.
 * - One `community.lexicon.calendar.event` per public event post (h-event), and one
 *   `community.lexicon.calendar.rsvp` per RSVP to an event that is itself an AT Protocol record
 *   (one of the site's own, or one on Smoke Signal or any other calendar app on the network).
 *
 * Record keys are worked out from the post itself, so a page can name its record at build time,
 * before the record is written, and a retry always overwrites the same record. Notes reach
 * Bluesky as ordinary posts through syndication ("Also post to"), not from here.
 */
import { SITE_IDENTITY } from './identity';
import { getPostPermalink } from './posts-types';

/** Casey's AT Protocol identity, which the handle caseyagollan.com resolves to. */
export const ATPROTO_DID = 'did:plc:s3fw2giksymfvruno3tvem4k';
export const ATPROTO_HANDLE = 'caseyagollan.com';
export const PUBLICATION_COLLECTION = 'site.standard.publication';
export const DOCUMENT_COLLECTION = 'site.standard.document';
export const BOOKMARK_COLLECTION = 'community.lexicon.bookmarks.bookmark';
export const EVENT_COLLECTION = 'community.lexicon.calendar.event';
export const RSVP_COLLECTION = 'community.lexicon.calendar.rsvp';
/** Written by readers in their own repos, never by the site: they follow the publication. */
export const SUBSCRIPTION_COLLECTION = 'site.standard.graph.subscription';
/** The publication's base URL. Each document's `path` is joined to it, so it has no trailing slash. */
export const PUBLICATION_URL = SITE_IDENTITY.url.replace(/\/$/, '');

const alphabet = '234567abcdefghijklmnopqrstuvwxyz';
/** A record key in TID form: 53 bits of microseconds since 1970, then a 10-bit clock id. */
export function tid(micros: bigint, clock: number): string {
	if (micros < 0n || micros >= 1n << 53n) throw new RangeError('Timestamp is outside TID range');
	let value = (micros << 10n) | BigInt(clock & 1023);
	let key = '';
	for (let i = 0; i < 13; i++) { key = alphabet[Number(value & 31n)] + key; value >>= 5n; }
	return key;
}

/** 32-bit FNV-1a: a small, stable hash that fills the parts of a key a date can't. */
function fnv(text: string): number {
	let hash = 0x811c9dc5;
	for (const byte of new TextEncoder().encode(text)) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
	return hash;
}

/** Fixed, so the publication's address never changes. */
/** Text cut to a lexicon's `maxGraphemes`, at a word when one is near, with an ellipsis. */
export function clampGraphemes(text: string, limit: number): string {
	const segments = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map(part => part.segment);
	if (segments.length <= limit) return text;
	const cut = segments.slice(0, limit - 1).join('');
	const space = cut.lastIndexOf(' ');
	return `${(space > cut.length / 2 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, '')}…`;
}

export const PUBLICATION_RKEY = tid(BigInt(Date.UTC(2026, 10, 18)) * 1000n, 0);
export const PUBLICATION_URI = `at://${ATPROTO_DID}/${PUBLICATION_COLLECTION}/${PUBLICATION_RKEY}`;

export interface RecordPost {
	type: string;
	date: string;
	slug: string;
	title?: string;
	draft?: boolean;
	bookmarkOf?: string;
	inReplyTo?: string;
	microformatType?: string;
	properties?: Record<string, unknown[]>;
	/** Earlier paths of a renamed post, oldest first. */
	previousUrls?: string[];
}

const dated = (post: RecordPost) => !post.draft && Number.isFinite(Date.parse(post.date));

/** Public articles with a title are documents; notes, likes and the rest are not long-form. */
export function isStandardDocument(post: RecordPost): boolean {
	return post.type === 'article' && dated(post) && !!post.title?.trim();
}

/** Public bookmarks of an https page. */
export function isBookmarkRecord(post: RecordPost): boolean {
	if (post.type !== 'bookmark' || !dated(post) || !post.bookmarkOf) return false;
	try { return ['https:', 'http:'].includes(new URL(post.bookmarkOf).protocol); } catch { return false; }
}

/** Public event posts (`h-event`) with a name. */
export function isEventRecord(post: RecordPost): boolean {
	return (post.type === 'event' || post.microformatType === 'h-event') && dated(post) && !!(post.title?.trim() || String(post.properties?.name?.[0] ?? '').trim());
}

/** Public RSVP posts with an answer and the event they answer. */
export function isRsvpRecord(post: RecordPost): boolean {
	const answer = post.properties?.rsvp?.[0];
	return dated(post) && typeof answer === 'string' && answer in RSVP_STATUS && !!(post.inReplyTo ?? post.properties?.['in-reply-to']?.[0]);
}
/** The site's RSVP answers (IndieWeb `p-rsvp`) as the calendar lexicon's statuses. */
export const RSVP_STATUS: Record<string, string> = {
	yes: `${RSVP_COLLECTION}#going`, no: `${RSVP_COLLECTION}#notgoing`,
	maybe: `${RSVP_COLLECTION}#interested`, interested: `${RSVP_COLLECTION}#interested`
};

/**
 * The AT-URI of the calendar event an RSVP answers, when the event is an AT Protocol record:
 * an `at://` address, or a Smoke Signal page (`smokesignal.events/<did or handle>/<rkey>`).
 * A handle is returned as given; the writer resolves it to a DID.
 */
export function atprotoEventUri(target: string): string | undefined {
	const at = target.match(/^at:\/\/([^/]+)\/community\.lexicon\.calendar\.event\/([a-z0-9._~:-]{1,512})$/i);
	if (at) return target;
	try {
		const url = new URL(target);
		const smoke = url.hostname === 'smokesignal.events' && url.pathname.match(/^\/([^/]+)\/([a-z0-9]{13})\/?$/i);
		if (smoke) return `at://${decodeURIComponent(smoke[1]).replace(/^@/, '')}/${EVENT_COLLECTION}/${smoke[2]}`;
	} catch { /* Not an address. */ }
}

/**
 * A post's record key: its publish time, with the sub-millisecond digits and clock id taken from
 * its first address. A renamed post keeps its key, since its first address never changes.
 */
export function recordKey(post: RecordPost): string {
	const first = post.previousUrls?.[0] ?? getPostPermalink(post);
	const hash = fnv(first);
	return tid(BigInt(Date.parse(post.date)) * 1000n + BigInt(hash % 1000), hash >>> 22);
}

export function documentUri(post: RecordPost): string {
	return `at://${ATPROTO_DID}/${DOCUMENT_COLLECTION}/${recordKey(post)}`;
}
