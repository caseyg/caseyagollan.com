/**
 * The site's tools for MCP clients (`/mcp`, the connector Casey adds to Claude): search the
 * site, read pages, look at pictures, Casey's saves (`my_saves`) and Micropub.
 *
 * How the set is shaped, for a model with a small context:
 * - One tool per intent, not per operation: `search_site` both finds and browses by date.
 * - Every result is bounded and says what it left out and how to get it, so nothing floods
 *   the context: a page comes 8,000 characters at a time, a post list is a line per post.
 * - Every result is enough to act on without reading again: searches carry each item's text.
 *
 * Every caller is Casey: `/mcp` only lets in tokens Casey approved.
 */
import { fetchPage, PAGE_LIMIT } from './fetch-page';
import { MICROPUB_TOOLS, micropubMcpClient, type MicropubCall } from './micropub-mcp';
import { daysBefore, findDocuments, loadAgentIndex, localDate, searchDocuments, SEARCH_TYPES, type AgentSearchDocument } from './site-search';
import { publishingConfig, type PublishingEnvironment } from '../publishing/config';
import { ARENA_ICON } from '../../blocks';
import { viewImage } from './view-image';
import { sourceBackend, sourcesFor, type SourceBackend, type Sources, type SourcesEnv } from '../sources/access';
import type { SearchResult, SourceHit, StoredDocument } from '../sources/index';
import { sourceName } from '../sources/registry';
import { SAVE_SOURCES, SOURCE_NAME, savedItem, savedList, savedPlaces, SavesError, type SavedItem, type SavedPage, type SaveSource, type SavesDeps, type SavesEnv } from '../saves';
import { ownerMicropub } from '../publishing/post-editor';

/** What a tool answers: text, or a picture. */
export type ToolOutput = { output: ({ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string })[] };

/** One tool: its name, what it does, its JSON Schema, and the code that runs it. */
export interface SiteTool {
	name: string;
	description: string;
	parameters: Record<string, unknown>;
	execute(args: unknown): Promise<ToolOutput>;
}

export interface ToolDeps {
	env: PublishingEnvironment & SavesEnv & SourcesEnv & { ASSETS?: Pick<Fetcher, 'fetch'>; IMAGES?: ImagesBinding };
	/** The site's own copy of Casey's saves, in place of the `SOURCES` binding: for tests. Null for none. */
	sources?: () => SourceBackend | null;
	/** The site's origin, for its own pages and search index. */
	origin: () => string;
	/** Micropub as Casey, in place of the site's own handler: for tests and `/mcp`'s own token. */
	micropub?: MicropubCall;
	now?: () => Date;
	/** Are.na, Raindrop and Readwise, in place of the real services: for tests. */
	savesFetch?: typeof fetch;
	/** Keeps the Worker alive for work that outlasts a tool call, such as refreshing a cached copy. */
	waitUntil?: (promise: Promise<unknown>) => void;
}

const text = (value: string): ToolOutput => ({ output: [{ type: 'text' as const, text: value }] });
const json = (value: unknown) => text(JSON.stringify(value));
export const isMicropubTool = (name: string) => name.startsWith('micropub_');
/** Reads Casey's Are.na, Raindrop and Readwise with Casey's own tokens, private items included. */
export const SAVES_TOOL = 'my_saves';

/** How much of a my_saves list is the items' own words, shared out among them. */
const LIST_BUDGET = 10_000;

/** An are.na address the API can read: a block, or a channel (`are.na/<owner>/<channel>`). Null for anything else there. */
export function arenaAddress(address: string): { block?: string } | null {
	let url: URL;
	try { url = new URL(address); } catch { return null; }
	if (!/^(www\.)?are\.na$/i.test(url.hostname)) return null;
	const parts = url.pathname.split('/').filter(Boolean);
	if (parts[0] === 'block' && /^\d+$/.test(parts[1] ?? '')) return { block: parts[1] };
	return parts.length === 2 && !['block', 'explore', 'about', 'blog', 'editorial', 'search', 'settings'].includes(parts[0]) ? {} : null;
}

/** A page of saved things as the model reads it: a line per item, each with as much of its text as fits. */
export function savesListing(source: SaveSource, page: SavedPage, query?: string) {
	const shared = page.items.length > 1 && page.items.every((item) => item.title === page.items[0].title && item.url === page.items[0].url);
	const lines = page.items.map((item) => ({ id: item.id, ...(shared ? {} : { title: clip(item.title, 100) }), kind: item.kind, ...(item.date ? { date: item.date } : {}), ...(shared ? {} : { url: item.url }), ...(item.private ? { private: true } : {}) }));
	const room = Math.max(60, Math.min(600, Math.floor((LIST_BUDGET - JSON.stringify(lines).length) / Math.max(1, lines.length))));
	const items = lines.map((line, index) => { const words = page.items[index].text; return words && words !== page.items[index].title ? { ...line, text: clip(words, room) } : line; });
	const total = page.total ?? items.length;
	return {
		source: SOURCE_NAME[source],
		...(page.place ? { in: page.place.in, title: page.place.title, ...(page.place.url ? { url: page.place.url } : {}), ...(page.place.private ? { private: true } : {}) } : {}),
		...(query ? { query } : {}),
		total, showing: items.length, items,
		...(page.more ? { more: page.more, note: `There are more: the same call with after: "${page.more}" gives the next page. Only page on if Casey asked for all of it.` } : !items.length ? { note: query ? 'Nothing matched. Try fewer or different words.' : 'Nothing here.' } : query && total > items.length ? { note: `The best ${items.length} of ${total} matches.` } : { note: 'That is the last of it.' })
	};
}

/** The most a tool result may be, in characters: about 3,000 tokens of a 32,000-token context. */
const RESULT_LIMIT = 12_000;
const clip = (value: string, limit: number) => value.length <= limit ? value : `${value.slice(0, limit).replace(/\s+\S*$/, '')}…`;
const first = (properties: Record<string, unknown[]> | undefined, key: string) => properties?.[key]?.[0];

/** A post's words from its Micropub `content`, which may be text, Markdown or `{ html }`. */
function contentText(value: unknown): string {
	if (typeof value === 'string') return value;
	const { html, value: plain } = (value ?? {}) as { html?: unknown; value?: unknown };
	return typeof plain === 'string' ? plain : typeof html === 'string' ? html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '';
}

/** One line of a post list: enough to recognise the post and pick it, not its whole source. */
export function postLine(item: { properties?: Record<string, unknown[]> }) {
	const p = item.properties;
	const kind = first(p, 'like-of') ? 'like' : first(p, 'repost-of') ? 'repost' : first(p, 'in-reply-to') ? 'reply' : first(p, 'bookmark-of') ? 'bookmark' : first(p, 'photo') ? 'photo' : first(p, 'name') ? 'article' : 'note';
	const of = first(p, 'like-of') ?? first(p, 'repost-of') ?? first(p, 'in-reply-to') ?? first(p, 'bookmark-of');
	const name = first(p, 'name'), words = clip(contentText(first(p, 'content')).replace(/\s+/g, ' ').trim(), 160);
	return {
		url: String(first(p, 'url') ?? ''),
		status: first(p, 'post-status') === 'draft' || first(p, 'draft') === true ? 'draft' : 'published',
		type: kind,
		date: String(first(p, 'published') ?? '').slice(0, 10),
		...(typeof name === 'string' && name ? { title: name } : {}),
		...(words ? { text: words } : {}),
		...(typeof of === 'string' ? { of } : {})
	};
}


/** The tools, for one caller. */
export function siteTools(deps: ToolDeps): SiteTool[] {
	const now = () => deps.now?.() ?? new Date();
	const config = publishingConfig(deps.env);
	const timeZone = config?.timeZone ?? 'America/New_York';

	const searchSite: SiteTool = {
		name: 'search_site',
		description: [
			'Find or browse everything on caseyagollan.com: Casey’s posts (notes, articles, photos, replies, bookmarks), likes and reposts, books in the library, wiki pages and Are.na saves.',
			'With `query`, the best matches. Without `query`, a list by date, newest first, with Casey’s own posts ahead of likes and reposts: use this for “what’s new”, “recent notes”, “what did Casey post in October”, with `days`, or `since` and `until`.',
			'One call covers every kind of thing: it returns the total, a count of each kind (`by_type`), and each result’s url, title, type, date, tags and text, so don’t search again per type or in other words unless it found nothing. The text is usually enough to answer from.'
		].join(' '),
		parameters: {
			type: 'object',
			properties: {
				query: { type: 'string', description: 'Words to look for; every word must appear, so use two or three key words, not a sentence. Leave out to list by date.' },
				type: { type: 'string', enum: [...SEARCH_TYPES], description: 'Only this kind. `post` is all of Casey’s own posts (not likes or reposts).' },
				days: { type: 'integer', minimum: 1, maximum: 3650, description: 'Only the last this many days: 7 for “this week”, 30 for “this month”.' },
				since: { type: 'string', description: 'Only on or after this date, YYYY-MM-DD.' },
				until: { type: 'string', description: 'Only on or before this date, YYYY-MM-DD.' },
				tag: { type: 'string', description: 'Only things with this tag.' },
				limit: { type: 'integer', minimum: 1, maximum: 30, description: 'How many results: 8 for a search, 15 for a list, if left out.' }
			}
		},
		async execute(args) {
			const input = args as { query?: string; type?: string; days?: number; since?: string; until?: string; tag?: string; limit?: number };
			const origin = deps.origin();
			const documents = await loadAgentIndex(deps.env.ASSETS, origin);
			const today = localDate(now(), timeZone);
			const days = Number(input.days) > 0 ? Math.round(Number(input.days)) : undefined;
			const since = input.since ?? (days ? daysBefore(today, days) : undefined);
			const found = findDocuments(documents, { query: input.query, type: input.type, tag: input.tag, since, until: input.until, limit: input.limit });
			const site = new URL(origin).origin;
			return json({
				...(since || input.until ? { dates: `${since ?? 'the start'} to ${input.until ?? today}` } : {}),
				total: found.total, by_type: found.by_type,
				results: found.results.map((result) => ({ ...result, url: new URL(result.url, site).href })),
				...(found.note ? { note: found.note } : {})
			});
		}
	};

	const fetchTool: SiteTool = {
		name: 'fetch_page',
		description: `Read a page as Markdown, with its title and byline: any page of this site or any public web page. Long pages come ${PAGE_LIMIT.toLocaleString('en-US')} characters at a time; the result says how to get the next part.`,
		parameters: {
			type: 'object',
			properties: {
				url: { type: 'string', description: 'The page’s full URL, or a path on caseyagollan.com.' },
				from: { type: 'integer', minimum: 0, description: 'Where to start, in characters, to continue a long page. Leave out to start at the top.' }
			},
			required: ['url']
		},
		async execute(args) {
			const input = args as { url?: string; from?: number };
			const address = String(input.url ?? '').trim();
			if (!address) throw new Error('Say which page: give its url.');
			// Are.na's pages are drawn in the browser, so reading one as a page gives nothing: its API has the channel or block.
			const arena = input.from ? null : arenaAddress(address);
			if (arena) {
				const from = savesDeps();
				return saves(async () => text(clip(JSON.stringify(arena.block
					? { source: 'Are.na', ...(await savedItem(from, 'arena', arena.block)) }
					: savesListing('arena', await savedList(from, 'arena', { in: address }))), RESULT_LIMIT * 1.5)));
			}
			const page = await fetchPage(address, { origin: deps.origin(), assets: deps.env.ASSETS, from: input.from });
			const end = page.from + page.markdown.length;
			return text([
				`# ${page.title}`, `URL: ${page.url}`, page.author ? `Author: ${page.author}` : '', page.published ? `Published: ${page.published}` : '', '',
				page.from ? `[Continuing from character ${page.from}.]\n\n${page.markdown}` : page.markdown,
				page.truncated ? `\n[This is characters ${page.from} to ${end} of ${page.total}. Only if you need the rest: fetch_page with the same url and from=${end}.]` : page.from ? '\n[The end of the page.]' : ''
			].filter((line, index) => line || index === 4).join('\n'));
		}
	};

	/** Micropub as Casey: a one-off token the site's own handler accepts. */
	const micropubCall = (): MicropubCall => deps.micropub ?? ownerMicropub(config!, {}, 'create update draft');
	const bridge = (name: string): SiteTool => {
		const tool = MICROPUB_TOOLS.find((one) => one.name === name)!;
		return {
			name, description: tool.description, parameters: tool.inputSchema as Record<string, unknown>,
			async execute(args) {
				const result = await micropubMcpClient(micropubCall()).call(name, args as Record<string, unknown>);
				if (result.isError) throw new Error(result.text.slice(0, 500));
				return text(clip(result.text, RESULT_LIMIT));
			}
		};
	};
	/**
	 * Our own view of the two reading tools. The bridge hands an MCP client each post's
	 * whole source, which for twenty posts is more than a small context holds; a model needs a
	 * line per post to choose from, and one post's source to edit.
	 */
	const micropub: SiteTool[] = config || deps.micropub ? [
		{
			name: 'micropub_list_posts',
			description: 'List Casey’s posts as the publishing system holds them, newest first, one line each (url, status, type, date, opening words): drafts included, which search_site never shows. For finding drafts and choosing a post to edit; to find or read published posts, use search_site.',
			parameters: {
				type: 'object',
				properties: {
					drafts_only: { type: 'boolean', description: 'Only unpublished drafts.' },
					post_type: { type: 'string', enum: ['note', 'article', 'bookmark', 'like', 'repost', 'reply', 'photo'], description: 'Only this type.' },
					limit: { type: 'integer', minimum: 1, maximum: 40, description: 'How many, 15 if left out.' },
					after: { type: 'string', description: 'The `more` cursor from a previous call, for older posts.' }
				}
			},
				async execute(args) {
				const input = args as { drafts_only?: boolean; post_type?: string; limit?: number; after?: string };
				const limit = Math.min(Math.max(Math.round(Number(input.limit)) || 15, 1), 40);
				const call = micropubCall();
				const page = async (after?: string) => {
					const query = new URLSearchParams({ q: 'source', limit: String(input.drafts_only ? 100 : limit), 'p3k-content-type': 'text/markdown' });
					for (const property of ['name', 'content', 'published', 'post-status', 'draft', 'like-of', 'repost-of', 'in-reply-to', 'bookmark-of', 'photo']) query.append('properties[]', property);
					if (input.post_type) query.set('post-type', input.post_type);
					if (after) query.set('after', after);
					return await (await call(`?${query}`)).json() as { items?: { properties?: Record<string, unknown[]> }[]; paging?: { after?: string } };
				};
				let answer = await page(input.after);
				let lines = (answer.items ?? []).map(postLine);
				// Drafts are few and scattered among published posts: look through two pages here, rather than have the model page.
				if (input.drafts_only && answer.paging?.after) {
					answer = await page(answer.paging.after);
					lines = lines.concat((answer.items ?? []).map(postLine));
				}
				const posts = (input.drafts_only ? lines.filter((line) => line.status === 'draft') : lines).slice(0, limit);
				const oldest = lines.at(-1)?.date;
				return json({
					posts,
					...(input.drafts_only ? { looked_through: `the ${lines.length} newest${input.post_type ? ` ${input.post_type}` : ''} posts${oldest ? `, back to ${oldest}` : ''}` } : {}),
					...(answer.paging?.after ? { more: answer.paging.after } : {}),
					...(input.drafts_only && answer.paging?.after ? { note: 'Tell Casey how far back you looked. Go further back (after = more) only if Casey asks for older drafts.' } : {})
				});
			}
		},
		{
			name: 'micropub_get_post',
			description: 'Read one post’s source for editing: its properties, with the content as Markdown. To just read a post, use fetch_page.',
			parameters: { type: 'object', properties: { url: { type: 'string', description: 'The post’s URL on caseyagollan.com.' } }, required: ['url'] },
				async execute(args) {
				const url = String((args as { url?: string }).url ?? '');
				if (!url) throw new Error('Give the post’s url.');
				const source = await (await micropubCall()(`?${new URLSearchParams({ q: 'source', url, 'p3k-content-type': 'text/markdown' })}`)).json() as { type?: string[]; properties?: Record<string, unknown[]> };
				// Bookkeeping the site keeps beside a post (snapshots of liked posts, delivery receipts) is not for editing.
				const properties = Object.fromEntries(Object.entries(source.properties ?? {}).filter(([key]) => !key.startsWith('_') && !/snapshot/i.test(key)));
				return text(clip(JSON.stringify({ url, type: source.type, properties }), RESULT_LIMIT));
			}
		},
		bridge('micropub_create_post'),
		bridge('micropub_update_post')
	] : [];

	const savesDeps = (): SavesDeps => ({
		env: deps.env, fetcher: deps.savesFetch, waitUntil: deps.waitUntil,
		// What anyone can see of Casey's Are.na is already in the site's index.
		async publicArena(query, limit) {
			const documents = await loadAgentIndex(deps.env.ASSETS, deps.origin()).catch(() => [] as AgentSearchDocument[]);
			return searchDocuments(documents, query, { type: 'arena', limit }).map((found) => ({ ...found, url: found.source ?? found.url })).map((result): SavedItem => ({
				id: result.kind === 'channel' ? result.url.split('/').pop()! : result.url.replace(/^.*\/block\//, ''), title: result.title, url: result.url, kind: result.kind ?? 'block', date: result.date, text: result.excerpt,
				block: { kind: 'arena', url: result.url, title: result.title, meta: 'Are.na', excerpt: result.excerpt.slice(0, 300), icon: ARENA_ICON[result.kind ?? ''] }
			}));
		}
	});
	const sourceOf = (value: unknown): SaveSource | undefined => {
		const name = typeof value === 'string' ? value.trim().toLowerCase().replace(/[^a-z]/g, '') : '';
		return SAVE_SOURCES.find((source) => source === name) ?? (name === 'arena' || name === 'arenas' ? 'arena' : name === 'raindropio' ? 'raindrop' : name === 'reader' || name === 'readwisereader' ? 'readwise' : undefined);
	};
	/** A mistake in the asking is the tool's answer, worded to act on; anything else is a failure. */
	const saves = async <T>(work: () => Promise<T>): Promise<T> => {
		try { return await work(); } catch (error) {
			if (error instanceof SavesError) throw error;
			console.warn(JSON.stringify({ event: 'site_tools_saves_failed', detail: String((error as Error)?.message ?? error).slice(0, 200) }));
			throw new Error('That service couldn’t be reached just now. Tell Casey, and don’t try again this turn.');
		}
	};
	/** The site's own copy of Casey's saves. Every caller is Casey, so it reads as the owner. */
	const cache = (): { backend: SourceBackend; sources: Sources } | null => {
		const backend = deps.sources ? deps.sources() : sourceBackend(deps.env);
		const sources = sourcesFor(backend, { owner: true });
		return backend && sources ? { backend, sources } : null;
	};
	/** Longer than this since a source was synced, a search first asks for a sync and waits a little for it. */
	const STALE_MS = 20 * 60_000, SYNC_WAIT_MS = 8_000;
	/** Where the copy stands: which sources it holds, and how long ago each was synced. Brings a stale copy up to date first. */
	const cacheState = async (backend: SourceBackend) => {
		let status = await backend.status();
		const stale = status.some((entry) => entry.configured && (!entry.synced || now().getTime() - Date.parse(entry.synced) > STALE_MS));
		if (stale) {
			const sync = backend.tick().catch(() => []);
			deps.waitUntil?.(sync);
			await Promise.race([sync, new Promise((resolve) => setTimeout(resolve, SYNC_WAIT_MS))]);
			status = await backend.status();
		}
		return status;
	};
	const cachedLine = (hit: SourceHit & { score?: number }, room: number) => ({
		id: hit.key, source: sourceName(hit.source), title: clip(hit.title, 100), kind: hit.kind, ...(hit.date ? { date: hit.date } : {}), url: hit.url,
		...(hit.private && hit.source === 'arena' ? { private: true } : {}), ...(hit.highlights ? { highlights: hit.highlights } : {}), ...(hit.places.length ? { in: hit.places.slice(0, 3).join(', ') } : {}),
		...(hit.excerpt && hit.excerpt !== hit.title ? { text: clip(hit.excerpt, room) } : {}), ...(hit.score !== undefined ? { likeness: hit.score } : {})
	});
	const cachedDocument = (document: StoredDocument, from: number) => {
		const end = from + document.text.length;
		return {
			source: sourceName(document.source), id: document.key, title: document.title, kind: document.kind, url: document.url, ...(document.openUrl ? { open: document.openUrl } : {}), ...(document.date ? { date: document.date } : {}),
			...(document.author ? { author: document.author } : {}), ...(document.site ? { site: document.site } : {}), ...(document.private && document.source === 'arena' ? { private: true } : {}),
			...(document.places.length ? { in: document.places } : {}), ...(document.tags.length ? { tags: document.tags } : {}), ...(document.summary ? { summary: clip(document.summary, 1200) } : {}),
			...Object.fromEntries(Object.entries(document.extra).filter(([key]) => ['note', 'progress', 'words', 'addedBy', 'file', 'favorite'].includes(key))),
			...(document.allHighlights.length ? { highlights: document.allHighlights.slice(0, 40).map((highlight) => ({ text: clip(highlight.text, 1000), ...(highlight.note ? { note: highlight.note } : {}) })) } : {}),
			...(document.text ? { content: document.text } : {}),
			...(document.textFrom === 'page' ? { content_from: 'the page it links to, read by this site' } : {}),
			...(end < document.length ? { more: `Characters ${from} to ${end} of ${document.length}. Only if you need the rest: the same call with from=${end}.` } : {})
		};
	};
	const mySaves: SiteTool = {
		name: SAVES_TOOL,
		description: [
			'Casey’s own saves outside the site: Are.na, Raindrop and Readwise (Reader documents’ whole text, and every highlight), from the site’s own copy.',
			'`query`: the best matches across every source, through titles, texts, notes and highlights. `days` or `since` alone: what was saved then, newest first. `item`: one thing whole. `like`: things similar to an item or a picture.',
			'`source` with `in`: everything that place holds, 40 at a time; `source` alone: its places.'
		].join(' '),
		parameters: {
			type: 'object',
			properties: {
				query: { type: 'string', description: 'Two or three key words.' },
				source: { type: 'string', enum: [...SAVE_SOURCES], description: 'Only this source. Needed with `in`.' },
				days: { type: 'integer', minimum: 1, maximum: 3650, description: 'Saved in the last this many days.' },
				since: { type: 'string', description: 'Saved on or after YYYY-MM-DD.' },
				until: { type: 'string', description: 'Saved on or before YYYY-MM-DD.' },
				kind: { type: 'string', description: 'article, pdf, video, tweet, link, image, text, book…' },
				tag: { type: 'string', description: 'Only what has this tag.' },
				item: { type: 'string', description: 'The id or address of one thing, to read it in full with its highlights.' },
				like: { type: 'string', description: 'An item’s id, or a picture’s address: what is similar.' },
				in: { type: 'string', description: 'With `source`, the place to list, by title, id or address. Are.na: a channel (“Calm Technology Research”, or its are.na URL). Raindrop: a collection, or `unsorted`, or `all`. Readwise: a shelf (inbox, later, shortlist, archive, feed), `tag:<name>`, `highlights` (everything highlighted; `highlights:books` or `:articles` for one kind), or a highlighted book or article’s title for its highlights.' },
				after: { type: 'string', description: 'The `more` value from a previous call, for the next page.' },
				from: { type: 'integer', minimum: 0, description: 'With `item`: where to continue a long text, in characters.' },
				limit: { type: 'integer', minimum: 1, maximum: 40, description: 'Results wanted; 12 by default.' }
			}
		},
		async execute(args) {
			const input = args as { source?: unknown; in?: unknown; query?: unknown; item?: unknown; after?: unknown; from?: unknown; days?: unknown; since?: unknown; until?: unknown; kind?: unknown; tag?: unknown; like?: unknown; limit?: unknown };
			const source = sourceOf(input.source);
			const word = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 300) : typeof value === 'number' ? String(value) : undefined;
			const place = word(input.in), query = word(input.query), item = word(input.item), like = word(input.like), kind = word(input.kind), tag = word(input.tag);
			const date = (value: unknown) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value.trim()) ? value.trim().slice(0, 10) : undefined);
			const days = Number(input.days) > 0 ? Math.round(Number(input.days)) : undefined;
			const since = date(input.since) ?? (days ? daysBefore(localDate(now(), timeZone), days) : undefined), until = date(input.until);
			const limit = Math.min(Math.max(Number(input.limit) || 12, 1), 40);
			const from = Math.max(0, Number(input.from) || 0);
			const held = cache();
			const live = <T>(work: () => Promise<T>) => saves(work);
			// A failure of the copy is never the answer: the services themselves are asked instead.
			const fromCache = async <T>(work: (held: { backend: SourceBackend; sources: Sources }) => Promise<T | null>): Promise<T | null> => {
				if (!held) return null;
				try { return await work(held); } catch (error) {
					console.warn(JSON.stringify({ event: 'site_tools_sources_failed', detail: String((error as Error)?.message ?? error).slice(0, 120) }));
					return null;
				}
			};

			if (like) {
				const found = await fromCache(({ sources }) => /^https:\/\/\S+\.(jpe?g|png|webp|gif)(\?\S*)?$/i.test(like)
					? sources.get(like).then((known) => known ? sources.similar({ like: known.key, source, limit }) : sources.similar({ image: like, what: 'image', source, limit }))
					: sources.similar({ like, source, limit }));
				if (!found?.length) return json({ like, items: [], note: 'Nothing similar was found: either that item isn’t in the copy of Casey’s saves, or likeness hasn’t been worked out for it yet. A search with `query` on its subject is the next best thing.' });
				return json({ like, showing: found.length, items: found.map((hit) => cachedLine(hit, 200)) });
			}

			if (item) {
				const document = await fromCache(({ sources }) => sources.get(item, { source, from, limit: 8000 }));
				if (document) return text(clip(JSON.stringify(cachedDocument(document, from)), RESULT_LIMIT));
				if (!source) throw new SavesError('That item isn’t in the site’s copy. Give the `id` exactly as a list gave it, or say which `source` it is from.');
				return live(async () => text(clip(JSON.stringify({ source: SOURCE_NAME[source], ...(await savedItem(savesDeps(), source, item, from)) }), RESULT_LIMIT)));
			}

			if (!place && (query || since || until || kind || tag)) {
				const answer = await fromCache(async ({ backend, sources }) => {
					const status = await cacheState(backend);
					const wanted = status.filter((entry) => entry.configured && (!source || entry.source === source));
					// A source that was never copied can't answer for itself: the service is asked, when one was named.
					if (!wanted.some((entry) => entry.documents > 0)) return null;
					let result: SearchResult = await sources.search({ query, source, kind, tag, since, until, limit });
					let related: (SourceHit & { score?: number })[] = [];
					// Few matches by word: add what is about the same thing in other words.
					if (query && result.total < 3) {
						const seen = new Set(result.hits.map((hit) => hit.key));
						related = (await sources.similar({ query, source, limit: 6 }).catch(() => [])).filter((hit) => !seen.has(hit.key));
					}
					const incomplete = wanted.filter((entry) => !entry.everything);
					if (!result.total && !related.length && source && query && incomplete.length) return null;
					const hits = result.hits;
					const room = Math.max(80, Math.min(400, Math.floor(LIST_BUDGET / Math.max(1, hits.length + related.length))));
					const oldest = wanted.map((entry) => Date.parse(entry.synced ?? '')).filter(Number.isFinite).sort((a, b) => a - b)[0];
					const minutes = oldest ? Math.max(0, Math.round((now().getTime() - oldest) / 60_000)) : undefined;
					const notes = [
						!result.total && !related.length ? 'Nothing matched. Try fewer or different words.' : '',
						result.matched === 'any' ? 'Nothing had every word, so these have some of them.' : '',
						result.total > hits.length ? `The best ${hits.length} of ${result.total}. Narrow it with more words, \`source\`, \`kind\` or dates rather than paging.` : '',
						hits.some((hit) => hit.length > 400) || related.length ? 'To read one in full: my_saves with `item` and its id.' : '',
						incomplete.length ? `${incomplete.map((entry) => entry.name).join(' and ')} ${incomplete.length > 1 ? 'are' : 'is'} still being copied for the first time, so older things may be missing.` : ''
					].filter(Boolean).join(' ');
					return {
						...(query ? { query } : {}), ...(source ? { source: SOURCE_NAME[source] } : { sources: wanted.filter((entry) => entry.documents).map((entry) => entry.name).join(', ') }),
						...(since || until ? { dates: `${since ?? 'the start'} to ${until ?? localDate(now(), timeZone)}` } : {}),
						total: result.total, showing: hits.length, items: hits.map((hit) => cachedLine(hit, room)),
						...(related.length ? { related: related.map((hit) => cachedLine(hit, room)) } : {}),
						...(minutes !== undefined ? { synced: minutes < 2 ? 'just now' : `${minutes} minutes ago` } : {}), ...(notes ? { note: notes } : {})
					};
				});
				if (answer) return text(clip(JSON.stringify(answer), RESULT_LIMIT * 1.5));
				if (!source) throw new SavesError(query ? 'The site’s copy of Casey’s saves isn’t ready here. Say which `source` to ask directly: arena, raindrop or readwise.' : 'Listing by date needs the site’s copy of Casey’s saves, which isn’t ready here. Give `source` with `in` or `query` instead.');
				if (!query) throw new SavesError(`Listing ${SOURCE_NAME[source]} by date needs the site’s copy, which isn’t ready here. Give \`in\` or \`query\`.`);
				return live(async () => text(clip(JSON.stringify(savesListing(source, await savedList(savesDeps(), source, { query, after: word(input.after) }), query)), RESULT_LIMIT * 1.5)));
			}

			if (!source) throw new Error('Give `query` (to search everything), `days`, `item` or `like`; or `source`, to list one of its places with `in`.');
			return live(async () => {
				if (!place && !query) {
					const places = await savedPlaces(savesDeps(), source);
					return json({ source: SOURCE_NAME[source], places: places.slice(0, 150).map(({ title, in: key, count, private: hidden, updated }) => ({ title: clip(title, 80), in: key, ...(count !== undefined ? { count } : {}), ...(hidden ? { private: true } : {}), ...(updated ? { updated } : {}) })), ...(places.length > 150 ? { note: `The first 150 of ${places.length}.` } : {}), how: 'List one with `in` (its title or its `in`).' });
				}
				return text(clip(JSON.stringify(savesListing(source, await savedList(savesDeps(), source, { in: place, query, after: word(input.after) }), query)), RESULT_LIMIT * 1.5));
			});
		}
	};

	const viewImageTool: SiteTool = {
		name: 'view_image',
		description: 'Look at a picture: a photo post’s image, a book’s cover, any public image URL. You see the image itself.',
		parameters: { type: 'object', properties: { url: { type: 'string', description: 'The image’s full URL, or a path on caseyagollan.com.' } }, required: ['url'] },
		async execute(args) {
			const image = await viewImage(String((args as { url?: string }).url ?? ''), { origin: deps.origin(), assets: deps.env.ASSETS, images: deps.env.IMAGES });
			return { output: [{ type: 'text' as const, text: `The picture at ${image.url}:` }, { type: 'image' as const, data: image.data, mimeType: image.mimeType }] };
		}
	};

	return [searchSite, fetchTool, viewImageTool, mySaves, ...micropub];
}
