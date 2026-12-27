/**
 * Casey's public Are.na as posts (Casey, 2026-12-27): a block is a bookmark, one of Casey's own
 * channels is a collection, and someone else's block or channel that Casey connected is a bookmark
 * dated by the connection. A post says which channels it was connected to (`collected-in`, h-cites),
 * and a collection lists what Casey put in it (`children`). `syndication` is the Are.na address.
 *
 * `planArena` works out what the posts should say from what Are.na says and changes only what
 * differs, so the cron (`importer.ts`) and the backfill (`utils/import-arena.ts`) share it and either
 * can run twice. Only what anyone can see on Are.na is ever read into a post: public and closed
 * items, whoever's token the request was made with.
 */
import { ARENA_PROFILE, ARENA_USER, isOwn, isVisible, type ArenaItem } from '../../../arena';
import { sourceTags } from '../../../source-tag';
import { getPostPermalink } from '../../../posts-types';
import { createDocument, documentMetadata, type Json, type Properties } from '../document';
import type { GetJson } from './providers';
import { localTimestamp } from './timestamp';

export interface ArenaConnection {
	id: number;
	position?: number;
	connected_at: string;
	connected_by?: { slug?: string } | null;
}
/** An item as a channel lists it, with the connection that put it there. */
export interface ArenaEntry extends ArenaItem {
	connection?: ArenaConnection | null;
}
/** A channel and everything Casey connected to it. */
export interface ArenaChannel {
	channel: ArenaItem;
	contents: ArenaEntry[];
}
/** A post the site already has for an Are.na item. */
export interface ArenaPost {
	path: string;
	permalink: string;
	properties: Properties;
}
export interface ArenaNew {
	id: string;
	path: string;
	properties: Properties;
	/** Pictures to copy to the site's storage before the post is written. */
	picture?: { url: string; alt: string };
	thumbnail?: string;
}
export interface ArenaUpdate {
	path: string;
	replace: Properties;
}

const API = 'https://api.are.na/v3';
/** The `pesos-source` id of an item. */
export const arenaId = (item: Pick<ArenaItem, 'id' | 'type'>) => `arena:${item.type === 'Channel' ? 'channel' : 'block'}:${item.id}`;
const ready = (item: ArenaItem) => !item.state || item.state === 'available';
const httpUrl = (value: unknown) => {
	try {
		const url = new URL(String(value));
		return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined;
	} catch { return undefined; }
};

/** The item's address on Are.na. */
export function arenaUrl(item: ArenaItem): string {
	if (item.type !== 'Channel') return `https://www.are.na/block/${item.id}`;
	const owner = item.owner?.slug ?? ARENA_USER;
	return `${owner === ARENA_USER ? ARENA_PROFILE : `https://www.are.na/${encodeURIComponent(owner)}`}/${encodeURIComponent(item.slug ?? String(item.id))}`;
}

/** What the item is called, when anyone named it; a text block's words are its content, not its name. */
export function arenaName(item: ArenaItem): string | undefined {
	return [item.title, item.source?.title, item.embed?.title, item.attachment?.filename].map((value) => value?.replace(/\s+/g, ' ').trim()).find(Boolean);
}

/** Are.na writes a quote's mark as an entity, which Markdown would show as a letter. */
const markdown = (value?: { markdown?: string | null; plain?: string | null } | null) => (value?.markdown ?? value?.plain ?? '').replace(/^(?:&gt; ?)+/gm, (marks) => marks.replaceAll('&gt;', '>')).trim();

/** Its name in a list of a channel's contents: a text block is known by how it starts. */
function listName(item: ArenaItem): string {
	const name = arenaName(item);
	if (name) return name;
	const words = (item.content?.plain ?? '').replace(/\s+/g, ' ').trim();
	return words ? (words.length > 90 ? `${words.slice(0, 89).trimEnd()}…` : words) : `${item.type} on Are.na`;
}

const cite = (properties: Properties): Json => ({ type: ['h-cite'], properties });
const citeProperties = (value: Json): Properties => (value && typeof value === 'object' && !Array.isArray(value) && value.properties && typeof value.properties === 'object' && !Array.isArray(value.properties) ? (value.properties as Properties) : {});
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);

export interface ArenaPlan {
	create: ArenaNew[];
	update: ArenaUpdate[];
}
export interface PlanOptions {
	/** The posts the site has, by `pesos-source` id. */
	posts: Map<string, ArenaPost>;
	/** File names already used, across every folder: a permalink doesn't say which folder a post is in. */
	occupied: Iterable<string>;
	timeZone: string;
	/** The site's origin, for links between its own pages. */
	origin: string;
	/** Items from before this are left alone when the site has no post for them. */
	since?: string;
}

/**
 * What to write so the site matches these channels. `channels` holds only the ones that were read;
 * a post keeps what it says about every other channel. `blocks` are Casey's own blocks, which may be
 * in no channel at all.
 */
export function planArena(channels: ArenaChannel[], blocks: ArenaItem[], options: PlanOptions): ArenaPlan {
	const { posts, timeZone } = options;
	const since = options.since ? Date.parse(options.since) : -Infinity;
	const origin = new URL(options.origin).origin;
	const used = new Set([...options.occupied].map((path) => path.split('/').pop()));
	const items = new Map<string, { item: ArenaItem; date: string; connections: { channel: ArenaItem; at: string }[] }>();
	const usable = (item: ArenaItem) => ready(item) && isVisible(item) && /^\d+$/.test(String(item.id));
	const add = (item: ArenaItem, connected?: { channel: ArenaItem; at: string }) => {
		const id = arenaId(item);
		// Casey's own item dates from when it was made, anyone else's from when Casey connected it.
		const date = isOwn(item) ? item.created_at : connected?.at;
		if (!date || !Number.isFinite(Date.parse(date))) return;
		const known = items.get(id) ?? { item, date, connections: [] };
		if (Date.parse(date) < Date.parse(known.date)) known.date = date;
		if (connected) known.connections.push(connected);
		items.set(id, known);
	};
	const read = channels.filter(({ channel }) => channel.type === 'Channel' && usable(channel));
	const contents = (entry: ArenaChannel) => entry.contents.filter((item) => usable(item) && item.connection?.connected_by?.slug === ARENA_USER);
	for (const { channel } of read) if (isOwn(channel)) add(channel);
	for (const block of blocks) if (usable(block) && isOwn(block)) add(block);
	for (const entry of read) for (const item of contents(entry)) add(item, { channel: entry.channel, at: item.connection!.connected_at });

	// Every new post's address is settled first, so posts can link to each other.
	const fresh = new Map<string, { path: string; published: string }>();
	const pages = new Map<string, string>();
	for (const [id, { item, date }] of items) {
		const post = posts.get(id);
		if (post) { pages.set(id, post.permalink); continue; }
		if (Date.parse(date) < since) continue;
		const published = localTimestamp(date, timeZone);
		const day = published.slice(0, 10);
		const base = item.type === 'Channel' ? (item.slug ?? '').replace(/[^a-zA-Z0-9_-]+/g, '-') || `arena-${item.id}` : `arena-${item.id}`;
		let slug = base;
		for (let n = 2; used.has(`${day}-${slug}.md`); n++) slug = `${base}-${n}`;
		used.add(`${day}-${slug}.md`);
		fresh.set(id, { path: `${item.type === 'Channel' && isOwn(item) ? 'collections' : 'bookmarks'}/${day}-${slug}.md`, published });
		pages.set(id, new URL(getPostPermalink({ date: published, slug }), origin).href);
	}

	const collected = ({ channel, at }: { channel: ArenaItem; at: string }): Json => {
		const id = arenaId(channel);
		return cite({ uid: [id], name: [listName(channel)], url: [pages.get(id) ?? arenaUrl(channel)], published: [localTimestamp(at, timeZone)] });
	};
	const readIds = new Set(read.map(({ channel }) => arenaId(channel)));
	const membership = (id: string, existing: Json[] = []): Json[] => {
		// A channel that wasn't read this time still holds what it held.
		const kept = existing.filter((value) => !readIds.has(String(citeProperties(value).uid?.[0] ?? '')));
		const now = (items.get(id)?.connections ?? []).map(collected);
		return [...kept, ...now].sort((a, b) => String(citeProperties(a).published?.[0] ?? '').localeCompare(String(citeProperties(b).published?.[0] ?? '')));
	};
	const children = (entry: ArenaChannel): Json[] =>
		contents(entry)
			.sort((a, b) => (b.connection!.position ?? 0) - (a.connection!.position ?? 0))
			.map((item) => {
				const id = arenaId(item);
				return cite({ uid: [id], name: [listName(item)], url: [pages.get(id) ?? arenaUrl(item)] });
			});

	const create: ArenaNew[] = [];
	const update: ArenaUpdate[] = [];
	const own = new Map(read.filter(({ channel }) => isOwn(channel)).map((entry) => [arenaId(entry.channel), entry]));
	for (const [id, { item }] of items) {
		const at = fresh.get(id);
		if (!at) continue;
		const collection = own.get(id);
		const inside = membership(id);
		const text = [item.type === 'Text' ? markdown(item.content) : '', markdown(item.description)].filter(Boolean).join('\n\n');
		const name = arenaName(item);
		const list = collection ? children(collection) : [];
		create.push({
			id, path: at.path,
			properties: {
				...(collection ? {} : { 'bookmark-of': [httpUrl(item.source?.url) ?? arenaUrl(item)] }),
				...(name ? { name: [name] } : {}),
				published: [at.published],
				...(text ? { content: [text], 'p3k-content-type': ['text/markdown'] } : {}),
				...(list.length ? { children: list } : {}),
				...(inside.length ? { 'collected-in': inside } : {}),
				syndication: [arenaUrl(item)],
				category: sourceTags([id]),
				'pesos-source': [id]
			},
			...(item.type === 'Image' && item.image?.src?.startsWith('https://') ? { picture: { url: item.image.src, alt: item.image.alt_text ?? '' } } : {}),
			...(item.image?.small?.src?.startsWith('https://') ? { thumbnail: item.image.small.src } : {})
		});
	}
	for (const [id, post] of posts) {
		const replace: Properties = {};
		const before = post.properties['collected-in'] ?? [];
		// A post no channel read this time mentions, and that mentions none of them, has nothing to compare.
		if (items.has(id) || before.some((value) => readIds.has(String(citeProperties(value).uid?.[0] ?? '')))) {
			const inside = membership(id, before);
			if (!same(inside, before)) replace['collected-in'] = inside;
		}
		const collection = own.get(id);
		if (collection) {
			const list = children(collection);
			if (!same(list, post.properties.children)) replace.children = list;
		}
		if (Object.keys(replace).length) update.push({ path: post.path, replace });
	}
	return { create, update };
}

export type ArenaStore = (url: string) => Promise<string | undefined>;
/** The post's file, its pictures copied by `store`; a picture that can't be copied keeps its Are.na address. */
export async function arenaFile(post: ArenaNew, store?: ArenaStore, options: { archive?: boolean } = {}): Promise<{ path: string; content: string }> {
	const properties = { ...post.properties };
	if (post.picture) properties.photo = [{ url: (await store?.(post.picture.url)) ?? post.picture.url, alt: post.picture.alt }];
	const small = post.thumbnail ? await store?.(post.thumbnail) : undefined;
	// The small copy stands for the item in its collections, so a page of them doesn't load originals.
	if (small) properties.featured = [small];
	const content = documentMetadata(createDocument(properties), 'h-entry');
	return { path: post.path, content: options.archive ? content.replace(/^---\n/, '---\n_pesosArchive: true\n') : content };
}

/** Every page of a list, up to `limit` pages. */
async function pages<T>(get: (url: string) => Promise<{ data: T[]; meta?: { has_more_pages?: boolean } }>, url: string, limit = 30): Promise<T[]> {
	const found: T[] = [];
	for (let page = 1; page <= limit; page++) {
		const { data, meta } = await get(`${url}${url.includes('?') ? '&' : '?'}per=100&page=${page}`);
		if (!Array.isArray(data)) throw new Error('Invalid Are.na page');
		found.push(...data);
		if (!meta?.has_more_pages || !data.length) return found;
	}
	throw new Error('Too many Are.na pages');
}
/** What Casey connected to a channel. `user` is Casey's numeric id. Are.na refuses guests a channel by its number, so it is asked for by its slug. */
export function arenaContents(get: (url: string) => Promise<any>, channel: ArenaItem, user: number): Promise<ArenaEntry[]> {
	return pages<ArenaEntry>(get, `${API}/channels/${encodeURIComponent(channel.slug ?? String(channel.id))}/contents?sort=position_desc&user_id=${user}`);
}
export const arenaChannels = (get: (url: string) => Promise<any>) => pages<ArenaItem>(get, `${API}/users/${ARENA_USER}/contents?type=Channel&sort=updated_at_desc`);
export const arenaBlocks = (get: (url: string) => Promise<any>, limit?: number) =>
	limit === 1
		? get(`${API}/users/${ARENA_USER}/contents?type=Block&sort=created_at_desc&per=100&page=1`).then(({ data }) => { if (!Array.isArray(data)) throw new Error('Invalid Are.na page'); return data as ArenaItem[]; })
		: pages<ArenaItem>(get, `${API}/users/${ARENA_USER}/contents?type=Block&sort=created_at_desc`);

/** Each channel's `updated_at` when it was last brought up to date, by id. */
export type ArenaState = Record<string, string>;
/** Channels read in one run: guests get 30 requests a minute. */
const CHANNELS_PER_RUN = 10;

/**
 * One run of the ongoing import: the newest blocks, and the channels that changed since they were
 * last read. The returned state is saved only once the plan has been written in full.
 */
export async function arenaChanges(get: GetJson, options: PlanOptions, state: ArenaState = {}, token?: string, now = Date.now()): Promise<{ plan: ArenaPlan; state: ArenaState }> {
	const read = async (url: string) => (await get(url, token ? { Authorization: `Bearer ${token}` } : {})).data;
	const channels = (await arenaChannels(read)).filter((channel) => ready(channel) && isVisible(channel));
	const changed = channels.filter((channel) => channel.updated_at && state[channel.id] !== channel.updated_at).reverse().slice(0, CHANNELS_PER_RUN);
	const own = channels.find((channel) => channel.owner?.slug === ARENA_USER)?.owner as { id?: number } | undefined;
	if (changed.length && typeof own?.id !== 'number') throw new Error('Invalid Are.na identity');
	const readChannels: ArenaChannel[] = [];
	const next: ArenaState = Object.fromEntries(channels.flatMap((channel) => (state[channel.id] ? [[channel.id, state[channel.id]]] : [])));
	for (const channel of changed) {
		const contents = await arenaContents(read, channel, own!.id!);
		readChannels.push({ channel, contents });
		// A new block Are.na is still working on is picked up next time.
		if (contents.every((item) => ready(item) || now - Date.parse(item.created_at ?? '') > 86_400_000)) next[channel.id] = channel.updated_at!;
	}
	return { plan: planArena(readChannels, await arenaBlocks(read, 1), options), state: next };
}
