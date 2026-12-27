/**
 * Writes the site's records to Casey's AT Protocol repository (the Bluesky account
 * caseyagollan.com), so the site is first-class on the Atmosphere without a second account:
 *
 * - one `site.standard.publication` for the site and one `site.standard.document` per public
 *   article (Standard.site), which Bluesky and Standard.site readers show as the article;
 * - one `community.lexicon.bookmarks.bookmark` per public bookmark post;
 * - one `community.lexicon.calendar.event` per public event post, and one
 *   `community.lexicon.calendar.rsvp` per RSVP whose event is an AT Protocol record (one of the
 *   site's own events, or one made on Smoke Signal, atmo.rsvp or the like). An RSVP to an event that
 *   is only a web page stays a Webmention; the lexicon can only point at a record.
 *
 * Notes and the rest go out as ordinary Bluesky posts through syndication ("Also post to"), one
 * new post at a time, so nothing here ever posts to anyone's timeline.
 *
 * Each record's key is fixed by the post (`$lib/atproto.ts`), so pages link to their record at
 * build time and a write always overwrites the same record. What was last written is kept in the
 * private state bucket; a record is only written again when its content changes, so a quiet
 * five-minute run signs in to nothing. A record whose post is gone is deleted; records this site
 * did not write (bookmarks saved from another app) are never touched.
 *
 * Writes go through the same Bluesky agent as syndication: OAuth when it is connected and its
 * scope covers these collections, otherwise the app password.
 */
import { DeliveryError, safePublicFetch, safePublicImageFetch, type PublicFetcher } from './public-fetch';
import { checkDeliveryResponse } from './webmention';
import { preparePhotos, type PhotoSources, type PreparedPhoto } from './syndication-photos';
import { blueskyAgent, fallbackAgent, OAuthUnavailable, resolveDid, resolveHandle, type BlueskyAccount, type BlueskyAgent } from './bluesky-oauth';
import type { BookmarkRecord, EventRecord, Publication, RsvpRecord, StandardDocument } from './publication';
import { SITE_IDENTITY } from '../../identity';
import { ATPROTO_DID, clampGraphemes, BOOKMARK_COLLECTION, DOCUMENT_COLLECTION, EVENT_COLLECTION, RSVP_COLLECTION, PUBLICATION_COLLECTION, PUBLICATION_RKEY, PUBLICATION_URI, PUBLICATION_URL } from '../../atproto';

const STATE_KEY = 'private/atproto-records.json';
/** The square image Bluesky shows beside the publication's name. */
const ICON_URL = new URL('/author-avatar.webp', SITE_IDENTITY.url).href;
/** Writes in one run, so a first sync spreads over a few runs instead of one long one. */
export const WRITES_PER_RUN = 10;

/** A record's address and content hash, as AT Protocol strong references carry them. */
export interface StrongRef { uri: string; cid: string }
/** A Bluesky link card. Bluesky draws a Standard.site card when `associatedRefs` name a verified document. */
export interface LinkCard {
	uri: string; title: string; description: string; associatedRefs?: StrongRef[];
	/** The document's cover image blob, shown as the card's picture. */
	thumb?: unknown;
	/** A picture read and fitted for the card, uploaded as its `thumb` when it has none. */
	image?: PreparedPhoto;
}

interface Written { hash: string; cid: string; url: string }
export interface AtprotoState {
	publication?: { hash: string; cid: string; icon?: unknown };
	documents: Record<string, Written>;
	bookmarks: Record<string, Written>;
	events: Record<string, Written>;
	rsvps: Record<string, Written>;
	/** Cover images already uploaded, by picture address: a blob is uploaded once and named again. */
	covers?: Record<string, unknown>;
	/** Bookmarks and RSVPs another app already saved for the same page or event, by this site's key: left alone. */
	elsewhere?: Record<string, string>;
}
type Kept = 'documents' | 'bookmarks' | 'events' | 'rsvps';
const COLLECTIONS: Record<Kept, string> = { documents: DOCUMENT_COLLECTION, bookmarks: BOOKMARK_COLLECTION, events: EVENT_COLLECTION, rsvps: RSVP_COLLECTION };
export interface AtprotoDependencies {
	fetcher?: PublicFetcher;
	imageFetcher?: PublicFetcher;
	/** Where cover images are read from and shrunk to fit (the media bucket, Cloudflare Images). */
	photos?: PhotoSources;
	/** Dry run: work out what would be written and write nothing, not even the state. */
	dryRun?: boolean;
	/** Writes allowed in this run; `WRITES_PER_RUN` by default, unlimited in a dry run. */
	budget?: number;
	/** False: write only, deleting nothing (a sync of a few chosen posts). */
	removals?: boolean;
	/** Called with each write a dry run would have made. */
	onWrite?: (write: PlannedWrite) => void;
}
export interface PlannedWrite { action: 'put' | 'delete'; collection: string; rkey: string; record?: Record<string, unknown> }

const rgb = (r: number, g: number, b: number) => ({ $type: 'site.standard.theme.color#rgb', r, g, b });
/** The site's colours, from the tokens in app.css: gray page, white text, blue links. */
const basicTheme = { $type: 'site.standard.theme.basic', background: rgb(128, 128, 128), foreground: rgb(255, 255, 255), accent: rgb(0, 0, 255), accentForeground: rgb(255, 255, 255) };

export function publicationRecord(icon?: unknown): Record<string, unknown> {
	return {
		$type: PUBLICATION_COLLECTION, url: PUBLICATION_URL, name: clampGraphemes(SITE_IDENTITY.name, 500),
		...(SITE_IDENTITY.note ? { description: clampGraphemes(SITE_IDENTITY.note, 3000) } : {}),
		basicTheme, preferences: { showInDiscover: true }, ...(icon ? { icon } : {})
	};
}

/**
 * Every field of `site.standard.document` the site has something for. `content` carries the
 * Markdown as written, as `at.markpub.markdown` (the open union has no standard Markdown type yet;
 * markpub is the one Standard.site points to). Not written: `labels` (self-labels are only about
 * adult and graphic media), `links` (no link types are defined yet) and `contributors` (for people
 * other than the repository's owner, and every article is Casey's).
 */
export function documentRecord(document: StandardDocument, bskyPostRef?: StrongRef, coverImage?: unknown): Record<string, unknown> {
	return {
		$type: DOCUMENT_COLLECTION, site: PUBLICATION_URI, path: document.path, title: document.title,
		...(document.description ? { description: document.description } : {}),
		...(coverImage ? { coverImage } : {}),
		...(document.markdown ? { content: { $type: 'at.markpub.markdown', flavor: 'gfm', text: { $type: 'at.markpub.text', markdown: document.markdown } } } : {}),
		...(document.textContent ? { textContent: document.textContent } : {}),
		...(document.tags?.length ? { tags: document.tags } : {}),
		publishedAt: document.publishedAt,
		...(document.updatedAt ? { updatedAt: document.updatedAt } : {}),
		...(bskyPostRef ? { bskyPostRef } : {})
	};
}

export function bookmarkRecordValue(bookmark: BookmarkRecord): Record<string, unknown> {
	return { $type: BOOKMARK_COLLECTION, subject: bookmark.subject, createdAt: bookmark.createdAt, ...(bookmark.tags?.length ? { tags: bookmark.tags } : {}) };
}

export function eventRecordValue(event: EventRecord): Record<string, unknown> {
	const { rkey: _, ...fields } = event;
	return { $type: EVENT_COLLECTION, ...fields, uris: event.uris.map(uri => ({ $type: `${EVENT_COLLECTION}#uri`, ...uri })) };
}

export function rsvpRecordValue(rsvp: RsvpRecord, subject: StrongRef): Record<string, unknown> {
	return { $type: RSVP_COLLECTION, subject, status: rsvp.status, createdAt: rsvp.createdAt };
}

const sha = async (value: unknown) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))), byte => byte.toString(16).padStart(2, '0')).join('');
const sameSubject = (a: string, b: string) => { try { return new URL(a).href.replace(/\/$/, '') === new URL(b).href.replace(/\/$/, ''); } catch { return a === b; } };

/** Holds the state and one lazy sign-in for a run, and saves the state as each record is written. */
class Writer {
	private agent?: BlueskyAgent;
	private others: Partial<Record<string, { rkey: string; subject: string }[]>> = {};
	constructor(private bucket: R2Bucket, private account: BlueskyAccount, private etag: string | undefined, readonly state: AtprotoState, private dependencies: AtprotoDependencies) {}
	static async open(bucket: R2Bucket, account: BlueskyAccount, dependencies: AtprotoDependencies = {}): Promise<Writer> {
		const stored = await bucket.get(STATE_KEY);
		const state = stored ? await stored.json<Partial<AtprotoState>>() : {};
		return new Writer(bucket, account, stored?.etag, { ...state, documents: state.documents ?? {}, bookmarks: state.bookmarks ?? {}, events: state.events ?? {}, rsvps: state.rsvps ?? {} }, dependencies);
	}
	get fetcher() { return this.dependencies.fetcher ?? safePublicFetch; }
	get dryRun() { return this.dependencies.dryRun === true; }
	private async signIn(): Promise<BlueskyAgent> {
		if (this.agent) return this.agent;
		const agent = await blueskyAgent(this.account, this.fetcher);
		// Pages name records in this repository; never write them anywhere else.
		if (agent.did !== ATPROTO_DID) throw new DeliveryError('Bluesky account is not the site’s AT Protocol identity', false);
		return this.agent = agent;
	}
	/** One XRPC call; an OAuth token whose scope lacks these collections hands over to the app password. */
	private async call(method: string, body: unknown): Promise<Record<string, unknown>> {
		const send = async (agent: BlueskyAgent) => {
			const response = await agent.fetch(`${agent.service}/xrpc/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
			checkDeliveryResponse(response);
			try { return await response.json() as Record<string, unknown>; } catch { throw new DeliveryError('Invalid AT Protocol response', true); }
		};
		const agent = await this.signIn();
		try { return await send(agent); }
		catch (error) {
			if (!(error instanceof OAuthUnavailable) || agent.auth !== 'oauth') throw error;
			this.agent = await fallbackAgent(this.account, this.fetcher, undefined);
			return send(this.agent);
		}
	}
	/** No `validate`: a PDS that lacks these lexicons stores them as given. */
	private async put(collection: string, rkey: string, record: Record<string, unknown>): Promise<string> {
		if (this.dryRun) { this.dependencies.onWrite?.({ action: 'put', collection, rkey, record }); return 'dry-run'; }
		const result = await this.call('com.atproto.repo.putRecord', { repo: ATPROTO_DID, collection, rkey, record });
		if (typeof result.cid !== 'string') throw new DeliveryError('The PDS did not return a record CID', true);
		return result.cid;
	}
	private async delete(collection: string, rkey: string): Promise<void> {
		if (this.dryRun) { this.dependencies.onWrite?.({ action: 'delete', collection, rkey }); return; }
		await this.call('com.atproto.repo.deleteRecord', { repo: ATPROTO_DID, collection, rkey });
	}
	private async save(): Promise<void> {
		if (this.dryRun) return;
		const written = await this.bucket.put(STATE_KEY, JSON.stringify(this.state), { onlyIf: this.etag ? { etagMatches: this.etag } : { etagDoesNotMatch: '*' } });
		if (!written) throw new DeliveryError('AT Protocol record state raced another write', true);
		this.etag = written.etag;
	}
	private pds?: string;
	/** Reads from the public repository, on the PDS the DID names: no sign-in needed. */
	private async publicGet(path: string): Promise<Response> {
		this.pds ??= (await resolveDid(ATPROTO_DID, this.fetcher)).pds;
		return this.fetcher(`${this.pds}/xrpc/${path}`, { redirect: 'manual' });
	}
	private async uploadIcon(): Promise<unknown> {
		if (this.dryRun) return { $type: 'blob', ref: 'dry-run' };
		const image = await (this.dependencies.imageFetcher ?? safePublicImageFetch)(ICON_URL, { redirect: 'manual' });
		checkDeliveryResponse(image);
		const bytes = new Uint8Array(await image.arrayBuffer());
		if (bytes.byteLength > 1_000_000) throw new DeliveryError('Publication icon is larger than 1 MB', false);
		const agent = await this.signIn();
		const response = await agent.fetch(`${agent.service}/xrpc/com.atproto.repo.uploadBlob`, { method: 'POST', headers: { 'content-type': image.headers.get('content-type') ?? 'image/webp' }, body: bytes });
		checkDeliveryResponse(response);
		const result = await response.json() as { blob?: unknown };
		if (!result.blob || typeof result.blob !== 'object') throw new DeliveryError('The PDS did not return a blob', true);
		return result.blob;
	}
	/**
	 * An article's cover image as a blob: read from the media bucket or the web, shrunk under the
	 * lexicon's 1 MB like a Bluesky photo, and uploaded once.
	 */
	async cover(cover: { url: string; alt?: string } | undefined): Promise<unknown> {
		if (!cover) return;
		if (this.state.covers?.[cover.url]) return this.state.covers[cover.url];
		if (this.dryRun) return { $type: 'blob', ref: 'dry-run', url: cover.url };
		const [photo] = await preparePhotos('bluesky', [{ url: cover.url, alt: cover.alt ?? '' }], { ...this.dependencies.photos, fetcher: this.dependencies.photos?.fetcher ?? this.dependencies.imageFetcher });
		const agent = await this.signIn();
		const response = await agent.fetch(`${agent.service}/xrpc/com.atproto.repo.uploadBlob`, { method: 'POST', headers: { 'content-type': photo.type }, body: photo.bytes });
		checkDeliveryResponse(response);
		const result = await response.json() as { blob?: unknown };
		if (!result.blob || typeof result.blob !== 'object') throw new DeliveryError('The PDS did not return a blob', true);
		this.state.covers = { ...this.state.covers, [cover.url]: result.blob };
		return result.blob;
	}
	/** The post's own Bluesky copy as a strong reference. */
	private async bskyPostRef(url: string | undefined): Promise<StrongRef | undefined> {
		const match = url?.match(/^https:\/\/bsky\.app\/profile\/([^/]+)\/post\/([a-z2-7]{13})\/?$/);
		if (!match || (match[1] !== ATPROTO_DID && match[1] !== new URL(SITE_IDENTITY.url).hostname)) return;
		const response = await this.publicGet(`com.atproto.repo.getRecord?repo=${encodeURIComponent(ATPROTO_DID)}&collection=app.bsky.feed.post&rkey=${match[2]}`);
		if (response.status === 400 || response.status === 404) return;
		checkDeliveryResponse(response);
		const result = await response.json() as { uri?: unknown; cid?: unknown };
		return typeof result.uri === 'string' && typeof result.cid === 'string' ? { uri: result.uri, cid: result.cid } : undefined;
	}
	/** Records of a collection already in the repository that this site didn't write, read once a run, with what each points at. */
	private async otherRecords(collection: string, kept: Kept): Promise<{ rkey: string; subject: string }[]> {
		if (this.others[collection]) return this.others[collection]!;
		const ours = new Set(Object.keys(this.state[kept]));
		const found: { rkey: string; subject: string }[] = [];
		let cursor: string | undefined;
		for (let page = 0; page < 20; page++) {
			const response = await this.publicGet(`com.atproto.repo.listRecords?repo=${encodeURIComponent(ATPROTO_DID)}&collection=${collection}&limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
			checkDeliveryResponse(response);
			const result = await response.json() as { records?: { uri?: string; value?: { subject?: unknown } }[]; cursor?: string };
			for (const record of result.records ?? []) {
				const rkey = record.uri?.split('/').pop();
				const value = record.value?.subject;
				// A bookmark's subject is an address; an RSVP's is a strong reference to the event.
				const subject = typeof value === 'string' ? value : value && typeof value === 'object' && typeof (value as StrongRef).uri === 'string' ? (value as StrongRef).uri : undefined;
				if (rkey && !ours.has(rkey) && subject) found.push({ rkey, subject });
			}
			if (!result.cursor || !result.records?.length) break;
			cursor = result.cursor;
		}
		return this.others[collection] = found;
	}
	/** A record elsewhere on the network, as a strong reference: read from the PDS its DID names. */
	private async strongRef(uri: string): Promise<StrongRef | undefined> {
		const match = uri.match(/^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/);
		if (!match) return;
		const did = match[1].startsWith('did:') ? match[1] : await resolveHandle(match[1], this.fetcher).catch(() => undefined);
		if (!did) return;
		const { pds } = await resolveDid(did, this.fetcher);
		const response = await this.fetcher(`${pds}/xrpc/com.atproto.repo.getRecord?repo=${encodeURIComponent(did)}&collection=${encodeURIComponent(match[2])}&rkey=${encodeURIComponent(match[3])}`, { redirect: 'manual' });
		if (response.status === 400 || response.status === 404) return;
		checkDeliveryResponse(response);
		const result = await response.json() as { uri?: unknown; cid?: unknown };
		return typeof result.uri === 'string' && typeof result.cid === 'string' ? { uri: result.uri, cid: result.cid } : undefined;
	}

	/** Writes the publication if it's missing or has changed. */
	async publication(): Promise<{ ref: StrongRef; wrote: boolean }> {
		const hash = await sha(publicationRecord(ICON_URL));
		const known = this.state.publication;
		if (known?.hash === hash) return { ref: { uri: PUBLICATION_URI, cid: known.cid }, wrote: false };
		const icon = await this.uploadIcon();
		const cid = await this.put(PUBLICATION_COLLECTION, PUBLICATION_RKEY, publicationRecord(icon));
		this.state.publication = { hash, cid, icon };
		await this.save();
		return { ref: { uri: PUBLICATION_URI, cid }, wrote: true };
	}
	/** Writes an article's document if it's missing or has changed. */
	async document(publication: Pick<Publication, 'url' | 'document'>): Promise<{ ref: StrongRef; wrote: boolean; cover?: unknown }> {
		const document = publication.document!;
		const uri = `at://${ATPROTO_DID}/${DOCUMENT_COLLECTION}/${document.rkey}`;
		// The Bluesky link and the cover's address are part of the hash, so either changing writes it again.
		const hash = await sha(documentRecord(document, document.bskyPost ? { uri: document.bskyPost, cid: '' } : undefined, document.cover?.url));
		const known = this.state.documents[document.rkey];
		if (known?.hash === hash) return { ref: { uri, cid: known.cid }, wrote: false, cover: document.cover && this.state.covers?.[document.cover.url] };
		await this.publication();
		const ref = await this.bskyPostRef(document.bskyPost);
		// A picture that can't be read or shrunk leaves the document without a cover, not unwritten;
		// one that failed for a passing reason is tried again on the next run.
		let retryCover = false;
		const cover = await this.cover(document.cover).catch(error => { retryCover = !(error instanceof DeliveryError) || error.retryable; return undefined; });
		const cid = await this.put(DOCUMENT_COLLECTION, document.rkey, documentRecord(document, ref, cover));
		this.state.documents[document.rkey] = { hash: retryCover ? `${hash}:retry-cover` : hash, cid, url: publication.url };
		await this.save();
		return { ref: { uri, cid }, wrote: true, cover };
	}
	/** Writes a bookmark if it's missing or has changed, unless another app already saved that page. */
	async bookmark(publication: Pick<Publication, 'url' | 'bookmark'>): Promise<boolean> {
		const bookmark = publication.bookmark!;
		const hash = await sha(bookmarkRecordValue(bookmark));
		if (this.state.bookmarks[bookmark.rkey]?.hash === hash) return false;
		if (this.state.elsewhere?.[bookmark.rkey]) return false;
		if (!this.state.bookmarks[bookmark.rkey]) {
			const other = (await this.otherRecords(BOOKMARK_COLLECTION, 'bookmarks')).find(record => sameSubject(record.subject, bookmark.subject));
			if (other) {
				this.state.elsewhere = { ...this.state.elsewhere, [bookmark.rkey]: other.rkey };
				await this.save();
				return false;
			}
		}
		const cid = await this.put(BOOKMARK_COLLECTION, bookmark.rkey, bookmarkRecordValue(bookmark));
		this.state.bookmarks[bookmark.rkey] = { hash, cid, url: publication.url };
		await this.save();
		return true;
	}
	/** Writes an event post's calendar event if it's missing or has changed. */
	async event(publication: Pick<Publication, 'url' | 'event'>): Promise<{ ref: StrongRef; wrote: boolean }> {
		const event = publication.event!;
		const uri = `at://${ATPROTO_DID}/${EVENT_COLLECTION}/${event.rkey}`;
		const record = eventRecordValue(event);
		const hash = await sha(record);
		const known = this.state.events[event.rkey];
		if (known?.hash === hash) return { ref: { uri, cid: known.cid }, wrote: false };
		const cid = await this.put(EVENT_COLLECTION, event.rkey, record);
		this.state.events[event.rkey] = { hash, cid, url: publication.url };
		await this.save();
		return { ref: { uri, cid }, wrote: true };
	}
	/**
	 * Writes an RSVP when its event is a record: one of the site's own events (`events`, by page),
	 * or an event elsewhere on the network. An RSVP to a web page only is skipped, as is one already
	 * made for the same event from another app.
	 */
	async rsvp(publication: Pick<Publication, 'url' | 'rsvp'>, events: Map<string, Pick<Publication, 'url' | 'event'>>): Promise<boolean> {
		const rsvp = publication.rsvp!;
		const own = events.get(rsvp.event.replace(/#.*$/, '').replace(/\/?$/, '/'));
		const target = own ? `at://${ATPROTO_DID}/${EVENT_COLLECTION}/${own.event!.rkey}` : rsvp.eventUri;
		if (!target || this.state.elsewhere?.[rsvp.rkey]) return false;
		const hash = await sha({ target, status: rsvp.status, createdAt: rsvp.createdAt });
		if (this.state.rsvps[rsvp.rkey]?.hash === hash) return false;
		// An event that can't be read now is tried again on the next run.
		const subject = own ? (await this.event(own)).ref : await this.strongRef(target).catch(() => undefined);
		if (!subject) return false;
		if (!this.state.rsvps[rsvp.rkey]) {
			const other = (await this.otherRecords(RSVP_COLLECTION, 'rsvps')).find(record => record.subject === subject.uri);
			if (other) {
				this.state.elsewhere = { ...this.state.elsewhere, [rsvp.rkey]: other.rkey };
				await this.save();
				return false;
			}
		}
		const cid = await this.put(RSVP_COLLECTION, rsvp.rkey, rsvpRecordValue(rsvp, subject));
		this.state.rsvps[rsvp.rkey] = { hash, cid, url: publication.url };
		await this.save();
		return true;
	}
	async remove(kept: Kept, rkey: string): Promise<void> {
		await this.delete(COLLECTIONS[kept], rkey);
		delete this.state[kept][rkey];
		await this.save();
	}
}

export interface AtprotoSyncResult { publication: boolean; documents: number; bookmarks: number; events: number; rsvps: number; removed: number }

/**
 * Bring the records in line with the public posts: write new and changed records, and delete those
 * whose post is gone. Runs after each publication scan, so it also fills in the records of posts
 * published before it was turned on (records, not posts: nobody's timeline sees them).
 */
export async function syncAtprotoRecords(bucket: R2Bucket, account: BlueskyAccount, publications: Publication[], dependencies: AtprotoDependencies = {}): Promise<AtprotoSyncResult> {
	const writer = await Writer.open(bucket, account, dependencies);
	const result: AtprotoSyncResult = { publication: false, documents: 0, bookmarks: 0, events: 0, rsvps: 0, removed: 0 };
	let budget = dependencies.budget ?? (dependencies.dryRun ? Infinity : WRITES_PER_RUN);
	if ((await writer.publication()).wrote) { result.publication = true; budget--; }
	const articles = publications.filter(publication => publication.document);
	const bookmarks = publications.filter(publication => publication.bookmark);
	const events = publications.filter(publication => publication.event);
	const rsvps = publications.filter(publication => publication.rsvp);
	const eventPages = new Map(events.map(publication => [publication.url.replace(/\/?$/, '/'), publication]));
	const steps: [keyof Omit<AtprotoSyncResult, 'publication' | 'removed'>, Publication[], (publication: Publication) => Promise<boolean>][] = [
		['documents', articles, async item => (await writer.document(item)).wrote],
		['events', events, async item => (await writer.event(item)).wrote],
		['rsvps', rsvps, item => writer.rsvp(item, eventPages)],
		['bookmarks', bookmarks, item => writer.bookmark(item)]
	];
	for (const [count, items, write] of steps) for (const item of items) {
		if (budget <= 0) break;
		if (await write(item)) { result[count]++; budget--; }
	}
	const present: Record<Kept, Set<string>> = {
		documents: new Set(articles.map(item => item.document!.rkey)), bookmarks: new Set(bookmarks.map(item => item.bookmark!.rkey)),
		events: new Set(events.map(item => item.event!.rkey)), rsvps: new Set(rsvps.map(item => item.rsvp!.rkey))
	};
	if (dependencies.removals !== false) for (const kept of ['rsvps', 'events', 'documents', 'bookmarks'] as const) for (const rkey of Object.keys(writer.state[kept])) {
		if (budget <= 0) break;
		if (!present[kept].has(rkey)) { await writer.remove(kept, rkey); result.removed++; budget--; }
	}
	return result;
}

/**
 * The link card for an article's Bluesky post. The document and publication are written first,
 * so the card can name them; Bluesky draws its richer Standard.site card from those references.
 */
export async function standardSiteCard(bucket: R2Bucket, account: BlueskyAccount, publication: Pick<Publication, 'url' | 'document'>, dependencies: AtprotoDependencies = {}): Promise<LinkCard> {
	const document = publication.document!;
	const writer = await Writer.open(bucket, account, dependencies);
	const { ref, cover } = await writer.document(publication);
	const { ref: site } = await writer.publication();
	return { uri: publication.url, title: document.title, description: document.description ?? '', associatedRefs: [ref, site], ...(cover ? { thumb: cover } : {}) };
}
