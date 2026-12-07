/**
 * The syndication thread as post properties, shared by Micropub clients and the syndicate page.
 * See docs/indieweb-publishing/proposals/micropub-syndication-threads.md.
 */
import type { Json, Properties } from './document';
import { maxThreadPosts } from './syndication';

/** The posts of the social copy, in order; each later one replies to the one before. */
export const THREAD_PROPERTY = 'syndication-thread';
/**
 * One network's own copy, when it differs from the shared one: `syndication-thread-bluesky`,
 * `syndication-thread-mastodon`. The name ends with the last part of the network's syndicate-to uid.
 */
export const NETWORK_THREAD_PROPERTIES = { bluesky: `${THREAD_PROPERTY}-bluesky`, mastodon: `${THREAD_PROPERTY}-mastodon` } as const;
export type ThreadNetwork = keyof typeof NETWORK_THREAD_PROPERTIES;
const threadProperties: string[] = [THREAD_PROPERTY, ...Object.values(NETWORK_THREAD_PROPERTIES)];
/** Parallel to `photo`: which post of the thread each photo goes on, counted from 0. */
export const PHOTO_POST_PROPERTY = 'syndication-photo-post';
/**
 * One network's own placement, when its thread differs: `syndication-photo-post-bluesky`,
 * `syndication-photo-post-mastodon`. Parallel to `photo` like the shared one, and -1 leaves a
 * photo out of that network's copy.
 */
export const NETWORK_PHOTO_POST_PROPERTIES = { bluesky: `${PHOTO_POST_PROPERTY}-bluesky`, mastodon: `${PHOTO_POST_PROPERTY}-mastodon` } as const;
const networkPhotoProperties: string[] = Object.values(NETWORK_PHOTO_POST_PROPERTIES);
/**
 * Pictures from the post's text (or its `featured` picture) that the social copies carry, beside
 * the attached `photo`s: a URL, or `{ value, alt }`. The placement properties run over `photo`
 * and then these, in that order.
 */
export const COPY_PHOTO_PROPERTY = 'syndication-photo';
/**
 * The content warning each post of a network's copy goes out under, in place of the one the site
 * writes when an AI wrote some of the post: `syndication-content-warning-mastodon`. One value per
 * post of the thread, a post past the end taking the last one, so one value covers every post; an
 * empty one sends that post with no warning. Only Mastodon has content warnings.
 */
export const NETWORK_WARNING_PROPERTIES = { mastodon: 'syndication-content-warning-mastodon' } as const;
export type WarningNetwork = keyof typeof NETWORK_WARNING_PROPERTIES;
const warningProperties: string[] = Object.values(NETWORK_WARNING_PROPERTIES);
/** Longest content warning accepted; Mastodon counts it toward the post's 500 characters. */
export const maxWarning = 500;
/** Longest text of one post accepted in storage; each network's own limit is checked when sending. */
const maxPostText = 10000;

/** The `q=config` entry that tells clients the endpoint stores threads, and their limits. */
export function threadConfig() {
	return { property: THREAD_PROPERTY, 'network-properties': NETWORK_THREAD_PROPERTIES, 'photo-property': PHOTO_POST_PROPERTY, 'copy-photo-property': COPY_PHOTO_PROPERTY, 'network-photo-properties': NETWORK_PHOTO_POST_PROPERTIES, 'network-warning-properties': NETWORK_WARNING_PROPERTIES, 'max-posts': maxThreadPosts, 'max-photos-per-post': 4,
		limits: { bluesky: { characters: 300, 'link-length': 'actual' }, mastodon: { characters: 500, 'link-length': 23 } } };
}

/** A photo-post value: a whole number, sent as JSON or as form text. */
function postIndex(value: Json): number | undefined {
	const index = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
	return Number.isInteger(index) && index >= 0 && index < maxThreadPosts ? index : undefined;
}

/** A network's photo-post value: a post number, or -1 for a photo that network doesn't get. */
function networkPostIndex(value: Json): number | undefined {
	return value === -1 || value === '-1' ? -1 : postIndex(value);
}

/** Check thread properties sent by a client. Returns an error message, or nothing when they are valid. */
export function invalidThreadProperty(key: string, values: Json[]): string | undefined {
	if (threadProperties.includes(key)) {
		if (values.length > maxThreadPosts) return `A ${key} has at most ${maxThreadPosts} posts`;
		if (values.some(value => typeof value !== 'string' || !value.trim() || value.length > maxPostText)) return `Each ${key} value is the text of one post`;
	}
	if (key === PHOTO_POST_PROPERTY && values.some(value => postIndex(value) === undefined)) return `Each ${PHOTO_POST_PROPERTY} value is a post number from 0 to ${maxThreadPosts - 1}`;
	if (key === COPY_PHOTO_PROPERTY && values.some(value => !copyPhotoOf(value))) return `Each ${COPY_PHOTO_PROPERTY} value is an https URL, or { value, alt }`;
	if (warningProperties.includes(key) && (!values.length || values.length > maxThreadPosts || values.some(value => typeof value !== 'string' || value.length > maxWarning))) return `A ${key} has one value per post, up to ${maxThreadPosts}: a line of text of at most ${maxWarning} characters, or empty for no warning`;
	if (networkPhotoProperties.includes(key) && values.some(value => networkPostIndex(value) === undefined)) return `Each ${key} value is a post number from 0 to ${maxThreadPosts - 1}, or -1 to leave the photo out`;
}

/** The stored thread, when the post has one; with a network, that network's own copy. */
export function storedThread(properties: Record<string, unknown> | undefined, network?: ThreadNetwork): string[] | undefined {
	const values = properties?.[network ? NETWORK_THREAD_PROPERTIES[network] : THREAD_PROPERTY];
	const thread = Array.isArray(values) ? values.filter((value): value is string => typeof value === 'string' && !!value.trim()).slice(0, maxThreadPosts) : [];
	return thread.length ? thread : undefined;
}

/** Each network's own stored copy, for the networks that have one. */
export function storedNetworkThreads(properties: Record<string, unknown> | undefined): Partial<Record<ThreadNetwork, string[]>> {
	const threads: Partial<Record<ThreadNetwork, string[]>> = {};
	for (const network of Object.keys(NETWORK_THREAD_PROPERTIES) as ThreadNetwork[]) {
		const thread = storedThread(properties, network);
		if (thread) threads[network] = thread;
	}
	return threads;
}

/** Each photo's post, in the order of `photo`; missing entries mean the first post. */
export function storedPhotoPosts(properties: Record<string, unknown> | undefined): number[] {
	const values = properties?.[PHOTO_POST_PROPERTY];
	return Array.isArray(values) ? values.map(value => postIndex(value as Json) ?? 0) : [];
}

/** A `syndication-photo` value as a picture, or nothing when it isn't one. */
export function copyPhotoOf(value: unknown): { url: string; alt: string } | undefined {
	const record = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
	const url = typeof value === 'string' ? value : record ? record.value ?? record.url : undefined;
	const alt = record && typeof record.alt === 'string' ? record.alt.replace(/\s+/g, ' ').trim() : '';
	return typeof url === 'string' && /^https:\/\/[^\s]+$/.test(url) && url.length <= 2048 && alt.length <= 5000 ? { url, alt } : undefined;
}
/** The pictures from the text that the copies carry. */
export const storedCopyPhotos = (properties: Record<string, unknown> | undefined) => (Array.isArray(properties?.[COPY_PHOTO_PROPERTY]) ? properties![COPY_PHOTO_PROPERTY] as unknown[] : []).flatMap(value => copyPhotoOf(value) ?? []);

/** Each network's own placement, for the networks that have one: a post per photo, undefined where it is left out. */
export function storedNetworkPhotoPosts(properties: Record<string, unknown> | undefined): Partial<Record<ThreadNetwork, (number | undefined)[]>> {
	const placed: Partial<Record<ThreadNetwork, (number | undefined)[]>> = {};
	for (const network of Object.keys(NETWORK_PHOTO_POST_PROPERTIES) as ThreadNetwork[]) {
		const values = properties?.[NETWORK_PHOTO_POST_PROPERTIES[network]];
		if (Array.isArray(values) && values.length) placed[network] = values.map(value => { const post = networkPostIndex(value as Json) ?? 0; return post < 0 ? undefined : post; });
	}
	return placed;
}

/** Each network's own content warning per post, when the post sets them; an empty one means none. */
export function storedWarnings(properties: Record<string, unknown> | undefined): Partial<Record<WarningNetwork, string[]>> {
	const warnings: Partial<Record<WarningNetwork, string[]>> = {};
	for (const network of Object.keys(NETWORK_WARNING_PROPERTIES) as WarningNetwork[]) {
		const values = properties?.[NETWORK_WARNING_PROPERTIES[network]];
		if (Array.isArray(values) && values.length) warnings[network] = values.slice(0, maxThreadPosts).map(value => oneLine(typeof value === 'string' ? value : ''));
	}
	return warnings;
}
/** A post's warning from a list of them: a post past the end takes the last one. */
export const warningOf = (warnings: string[], index: number) => warnings[Math.min(index, warnings.length - 1)] ?? '';
/** A content warning as it is kept and sent: one line, without spaces at its ends. */
export const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, maxWarning);

/** What a save of the social copies holds. A part left out is not touched. */
export interface ThreadEdits {
	/** The shared thread; fewer than two posts removes it. */
	thread?: string[];
	/** Each photo's post in the shared thread, in the order of `photo`. */
	photoPosts?: number[];
	/** Each network's own copy; an empty one removes that network's. */
	threads?: Partial<Record<ThreadNetwork, string[]>>;
	/** Each network's own placement, -1 for a photo left out; an empty one removes that network's. */
	networkPhotoPosts?: Partial<Record<ThreadNetwork, number[]>>;
	/** Pictures from the text the copies carry; an empty list removes them. */
	copyPhotos?: Json[];
	/** Each network's own content warning per post; null removes them, so the site's own applies again. */
	warnings?: Partial<Record<WarningNetwork, string[] | null>>;
}
/** Properties to write for the social copies and their photo placement. */
export function threadUpdate(edits: ThreadEdits): { replace: Properties; delete: string[] } {
	const replace: Properties = {}; const remove: string[] = [];
	const { thread, photoPosts, copyPhotos } = edits;
	if (copyPhotos) { if (copyPhotos.length) replace[COPY_PHOTO_PROPERTY] = copyPhotos; else remove.push(COPY_PHOTO_PROPERTY); }
	if (thread) { if (thread.length > 1) replace[THREAD_PROPERTY] = thread; else remove.push(THREAD_PROPERTY); }
	if (photoPosts) { if (photoPosts.some(Boolean)) replace[PHOTO_POST_PROPERTY] = photoPosts; else remove.push(PHOTO_POST_PROPERTY); }
	for (const network of Object.keys(NETWORK_THREAD_PROPERTIES) as ThreadNetwork[]) {
		const own = edits.threads?.[network], placed = edits.networkPhotoPosts?.[network];
		if (own) { if (own.length) replace[NETWORK_THREAD_PROPERTIES[network]] = own; else remove.push(NETWORK_THREAD_PROPERTIES[network]); }
		if (placed) { if (placed.length) replace[NETWORK_PHOTO_POST_PROPERTIES[network]] = placed; else remove.push(NETWORK_PHOTO_POST_PROPERTIES[network]); }
	}
	for (const [network, warning] of Object.entries(edits.warnings ?? {}) as [WarningNetwork, string[] | null | undefined][]) {
		if (warning === undefined) continue;
		if (warning === null || !warning.length) remove.push(NETWORK_WARNING_PROPERTIES[network]); else replace[NETWORK_WARNING_PROPERTIES[network]] = warning;
	}
	return { replace, delete: remove };
}
