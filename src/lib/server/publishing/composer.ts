import { VERSION_HISTORY, historyValue } from '../../post-history';
import { LEG_KEYS, isCiteKind, type ComposerFields, type ComposerKind, type LegFields } from '../../composer-kinds';
export { fieldsFromForm } from '../../composer-kinds';
import { attributionParts } from '../../authorship';
import { copyNetworks, copyProblems, storedCopies } from '../../social-copies';
import { ProtocolError } from './auth';
import { draftFileId, draftFromLegacyJson, draftFromMarkdown, draftTitle, draftToMarkdown, type Draft } from './draft-file';
export { draftTitle, type Draft } from './draft-file';
import type { Json, Properties } from './document';
import type { PublishingConfig } from './micropub';
import { ownerMicropub } from './post-editor';

export interface MicropubEntry { type: string[]; properties: Properties; 'mp-slug'?: string[]; 'mp-syndicate-to'?: string[] }
/** `position`: where a drafts-hub draft stands in Casey's own order (`src/lib/draft-order.ts`); other drafts have none. */
export interface DraftSummary { id: string; kind: ComposerKind; title: string; /** The title it was given, whole; none when `title` only says what is in it. */ name?: string; updated: string; tags?: string[]; position?: number }

/** A draft's tags, from its comma-separated category field. */
export const draftTags = (fields: ComposerFields | undefined) => tags(fields?.category);
/** `tags` on a summary only when there are some. */
/** The title a draft was given, for its line in the drafts list. */
export const withName = (fields: ComposerFields) => (fields.name?.trim() ? { name: fields.name.replace(/\s+/g, ' ').trim() } : {});
export const withTags = (list: string[]) => (list.length ? { tags: list } : {});
/** A list of drafts; `unavailable` says why it came from the drafts folder rather than the drafts hub. */
export type DraftListing = DraftSummary[] & { unavailable?: string };
interface Dependencies { fetcher?: (url: string, init: RequestInit) => Promise<Response>; now?: () => Date; id?: () => string }

const invalid = (message: string): never => { throw new ProtocolError(422, 'invalid_request', message); };
const text = (value: string | undefined) => value?.replace(/\r\n?/g, '\n').trim() ?? '';
const tags = (value: string | undefined) => [...new Set((value ?? '').split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean))];
const list = (value: unknown) => (Array.isArray(value) ? value : []).filter((item): item is string => typeof item === 'string');

/** The UTC offset of a zone at an instant, in minutes. */
function offsetAt(ms: number, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms));
	const get = (type: string) => Number(parts.find(part => part.type === type)!.value);
	return (Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) - Math.floor(ms / 1000) * 1000) / 60000;
}

/** A `datetime-local` value read as wall-clock time in the site's zone, with its offset. */
export function zonedTimestamp(local: string, timeZone: string): string {
	const match = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
	if (!match) return invalid('Use a valid date and time.');
	const [year, month, day, hour, minute, second = '00'] = match.slice(1);
	const wall = Date.UTC(+year, +month - 1, +day, +hour, +minute, +second);
	let offset = offsetAt(wall, timeZone);
	offset = offsetAt(wall - offset * 60000, timeZone);
	const sign = offset < 0 ? '-' : '+';
	const abs = Math.abs(offset);
	return `${year}-${month}-${day}T${hour}:${minute}:${second}${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

function url(value: string | undefined, label: string, required = true): string | undefined {
	const trimmed = text(value);
	if (!trimmed) return required ? invalid(`${label} needs a URL.`) : undefined;
	try { const parsed = new URL(trimmed); if (['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password) return parsed.href; } catch { /* reported below */ }
	return invalid(`${label} must be an http or https URL.`);
}

function required(value: string | undefined, label: string): string {
	return text(value) || invalid(`${label} is required.`);
}

function location(value: string | undefined): Json | undefined {
	const trimmed = text(value);
	if (!trimmed) return;
	if (/^geo:[+-]?\d+(?:\.\d+)?,[+-]?\d+(?:\.\d+)?(?:;u=\d+(?:\.\d+)?)?$/.test(trimmed)) return trimmed;
	return { type: ['h-card'], properties: { name: [trimmed] } };
}

/** A geo: URI's coordinates, for venues and checkins. */
function coordinates(value: string | undefined): Properties {
	const match = text(value).match(/^geo:([+-]?\d+(?:\.\d+)?),([+-]?\d+(?:\.\d+)?)/);
	return match ? { latitude: [Number(match[1])], longitude: [Number(match[2])] } : {};
}

/** Minutes typed into the form, as an ISO 8601 duration. */
function minutes(value: string | undefined, label: string): string | undefined {
	const trimmed = text(value);
	if (!trimmed) return;
	const amount = Number(trimmed);
	if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) return invalid(`${label} must be a number of minutes.`);
	const whole = Math.round(amount);
	return `PT${whole >= 60 ? `${Math.floor(whole / 60)}H` : ''}${whole % 60 ? `${whole % 60}M` : ''}`;
}

/** A place's name, address and coordinates as h-card properties. */
function place(fields: ComposerFields, name: string): Properties {
	const card: Properties = { name: [name] };
	const site = url(fields['venue-url'], 'Venue URL', false);
	if (site) card.url = [site];
	for (const key of ['street-address', 'locality', 'region', 'country-name'] as const) if (text(fields[key])) card[key] = [text(fields[key])];
	return { ...card, ...coordinates(fields.location) };
}

/**
 * Turn the flat composer form into a Micropub create request. The Micropub
 * endpoint validates the result again before anything is written.
 */
export function entryFromFields(kind: ComposerKind, fields: ComposerFields, timeZone: string): MicropubEntry {
	const properties: Properties = {};
	const set = (key: string, value: Json | undefined) => { if (value !== undefined && value !== '') properties[key] = [value]; };
	const content = text(fields.content);
	const format = fields.format === 'html' || fields.format === 'text' ? fields.format : 'markdown';
	const setContent = (needed = false) => {
		if (!content) { if (needed) invalid('Content is required.'); return; }
		properties.content = [format === 'html' ? { html: content } : content];
		if (format === 'markdown') properties['p3k-content-type'] = ['text/markdown'];
	};
	const local = (value: string | undefined, label: string, needed = false) => {
		const trimmed = text(value);
		if (!trimmed) return needed ? invalid(`${label} is required.`) : undefined;
		return zonedTimestamp(trimmed, timeZone);
	};
	let type = 'h-entry';
	switch (kind) {
		case 'note': set('in-reply-to', url(fields['in-reply-to'], 'Reply to', false)); setContent(!list(fields.photo).length); break;
		case 'article': set('name', required(fields.name, 'Title')); set('summary', text(fields.summary)); set('featured', text(fields.featured)); setContent(true); break;
		case 'reply': set('in-reply-to', url(fields['in-reply-to'], 'Reply to')); setContent(true); break;
		case 'bookmark': set('bookmark-of', url(fields['bookmark-of'], 'Bookmark URL')); set('name', text(fields.name)); setContent(); break;
		case 'like': set('like-of', url(fields['like-of'], 'Like of')); break;
		case 'repost': set('repost-of', url(fields['repost-of'], 'Repost of')); setContent(); break;
		case 'rsvp': {
			set('in-reply-to', url(fields['in-reply-to'], 'Event URL'));
			if (!['yes', 'no', 'maybe', 'interested'].includes(fields.rsvp ?? '')) invalid('Choose an RSVP.');
			set('rsvp', fields.rsvp); setContent(); break;
		}
		case 'photo': if (!list(fields.photo).length) invalid('Add at least one photo.'); setContent(); break;
		case 'video': if (!list(fields.video).length) invalid('Add a video.'); setContent(); break;
		case 'event': {
			type = 'h-event';
			set('name', required(fields.name, 'Event name'));
			set('start', local(fields.start, 'Start', true)); set('end', local(fields.end, 'End'));
			set('location', location(fields['location-name'])); setContent(); break;
		}
		case 'review': {
			type = 'h-review';
			const item: Properties = { name: [required(fields['item-name'], 'Item name')] };
			const itemUrl = url(fields['item-url'], 'Item URL', false);
			if (itemUrl) item.url = [itemUrl];
			set('item', { type: ['h-product'], properties: item });
			set('name', text(fields.name));
			if (text(fields.rating)) {
				const rating = Number(fields.rating);
				if (!Number.isInteger(rating) || rating < 1 || rating > 5) invalid('Rate from one to five stars.');
				Object.assign(properties, { rating: [rating], best: [5], worst: [1] });
			}
			setContent(); break;
		}
		case 'itinerary': {
			const legs = fields.legs ?? [];
			if (!legs.length) invalid('Add at least one leg.');
			properties.itinerary = legs.map((leg, index) => {
				const leg_: Properties = {};
				for (const key of ['transit-type', 'operator', 'number'] as const) if (text(leg[key])) leg_[key] = [text(leg[key])];
				leg_.origin = [required(leg.origin, `Leg ${index + 1} origin`)];
				leg_.destination = [required(leg.destination, `Leg ${index + 1} destination`)];
				leg_.departure = [local(leg.departure, `Leg ${index + 1} departure`, true)!];
				leg_.arrival = [local(leg.arrival, `Leg ${index + 1} arrival`, true)!];
				return { type: ['h-leg'], properties: leg_ };
			});
			setContent(); break;
		}
		case 'quotation': {
			const quote = text(fields.quote), source = url(fields['cite-url'], 'Source URL', false);
			if (!quote && !source) invalid('Add the quotation or its URL.');
			const cite: Properties = {};
			if (quote) cite.content = [quote];
			if (text(fields['cite-author'])) cite.author = [text(fields['cite-author'])];
			if (text(fields['cite-name'])) cite.name = [text(fields['cite-name'])];
			if (source) cite.url = [source];
			set('quotation-of', quote || text(fields['cite-name']) || text(fields['cite-author']) ? { type: ['h-cite'], properties: cite } : source);
			setContent(); break;
		}
		case 'issue':
			set('in-reply-to', url(fields['in-reply-to'], 'Repository URL'));
			set('name', required(fields.name, 'Issue title')); setContent(true); break;
		case 'collection': {
			set('name', required(fields.name, 'Collection title'));
			const children = list(fields.children).map(child => url(child, 'Each item')!);
			if (!children.length) invalid('Add at least one link.');
			if (children.length > 500) invalid('A collection holds at most 500 links.');
			properties.children = children;
			setContent(); break;
		}
		case 'audio':
			if (!list(fields.audio).length) invalid('Add an audio file.');
			properties.audio = list(fields.audio).map(audio => url(audio, 'Audio')!);
			set('name', text(fields.name)); setContent(); break;
		case 'checkin':
			set('checkin', { type: ['h-card'], properties: place(fields, required(fields['venue-name'], 'Where you are')) });
			setContent(); break;
		case 'venue': {
			type = 'h-card';
			Object.assign(properties, place(fields, required(fields.name, 'Venue name')));
			setContent(); break;
		}
		case 'read': case 'watch': case 'listen': case 'play': case 'jam': {
			const cite: Properties = { name: [required(fields['cite-name'], 'The title')] };
			if (text(fields['cite-author'])) cite.author = [text(fields['cite-author'])];
			const link = url(fields['cite-url'], 'Its URL', false);
			if (link) cite.url = [link];
			set(`${kind}-of`, { type: ['h-cite'], properties: cite });
			if (kind === 'read') {
				if (!['to-read', 'reading', 'finished'].includes(fields['read-status'] ?? '')) invalid('Choose where you are in it.');
				set('read-status', fields['read-status']);
			}
			setContent(); break;
		}
		case 'exercise': {
			const workout: Properties = { activity: [required(fields.activity, 'Activity').toLowerCase()] };
			if (text(fields.distance)) workout.distance = [text(fields.distance)];
			const duration = minutes(fields.duration, 'Duration');
			if (duration) workout.duration = [duration];
			set('exercise', { type: ['h-exercise'], properties: workout });
			setContent(); break;
		}
		case 'recipe': {
			type = 'h-recipe';
			set('name', required(fields.name, 'Recipe name'));
			const ingredients = text(fields.ingredients).split('\n').map(line => line.replace(/^[-*•]\s*/, '').trim()).filter(Boolean);
			if (!ingredients.length) invalid('List at least one ingredient.');
			properties.ingredient = ingredients;
			set('yield', text(fields.yield)); set('duration', minutes(fields.duration, 'Time'));
			setContent(true); break;
		}
		case 'food': case 'drink':
			set(kind === 'food' ? 'ate' : 'drank', { type: ['h-food'], properties: { name: [required(fields['food-name'], kind === 'food' ? 'What you ate' : 'What you drank')] } });
			setContent(); break;
	}
	if (!['event', 'checkin', 'venue'].includes(kind)) set('location', location(fields.location));
	// The post's AI Attribution statement, when one was written in the options.
	const stated = typeof fields['ai-attribution'] === 'string' ? fields['ai-attribution'].trim().replace(/\s+/g, ' ') : '';
	if (attributionParts(stated)) set('ai-attribution', stated);
	// Whether visitors may scrub the post's versions, kept only when it isn't the type's default.
	const history = fields[VERSION_HISTORY];
	if (history === 'true' || history === 'false') set(VERSION_HISTORY, historyValue(kind, history === 'true'));
	const category = tags(fields.category);
	if (category.length) properties.category = category;
	const photos = list(fields.photo), alts = list(fields['photo-alt']);
	if (photos.length && !['like', 'repost', 'video', 'audio'].includes(kind)) properties.photo = photos.map((photo, index) => {
		const value = url(photo, 'Photo')!;
		return text(alts[index]) ? { value, alt: text(alts[index]) } : value;
	});
	const videos = list(fields.video);
	if (videos.length && kind === 'video') properties.video = videos.map(video => url(video, 'Video')!);
	const published = local(fields.published, 'Published');
	if (published) properties.published = [published];
	properties['post-status'] = ['published'];
	const entry: MicropubEntry = { type: [type], properties };
	const slug = text(fields.slug);
	if (slug) {
		if (!/^[\p{L}\p{N}][\p{L}\p{N}-]{0,119}$/u.test(slug)) invalid('Use letters, numbers and hyphens in the slug.');
		entry['mp-slug'] = [slug];
	}
	const targets = list(fields['syndicate-to']);
	if (targets.length) {
		entry['mp-syndicate-to'] = targets;
		// A copy written by hand goes with the post: the shared one, or a chosen network's own.
		const networks = copyNetworks(targets);
		const copies = storedCopies(fields, networks);
		for (const problem of copyProblems(copies, networks)) invalid(problem);
		for (const [network, posts] of Object.entries(copies)) properties[network === 'shared' ? 'syndication-thread' : `syndication-thread-${network}`] = posts;
	}
	return entry;
}

/**
 * The reverse of `entryFromFields`: a stored post's properties as the composer's form would hold
 * them, so a stored post can change type the way a post being written does. What the form has no
 * field for is left out; times lose their offset, as `datetime-local` fields have none.
 */
export function fieldsFromProperties(kind: ComposerKind, properties: Properties): ComposerFields {
	const fields: ComposerFields = {};
	const one = (values: Json[] | undefined) => typeof values?.[0] === 'string' ? values[0].trim() : typeof values?.[0] === 'number' ? String(values[0]) : '';
	const put = (key: string, value: string) => { if (value) fields[key] = value; };
	const inner = (value: Json | undefined): Properties | undefined => value && typeof value === 'object' && !Array.isArray(value) && value.properties && typeof value.properties === 'object' && !Array.isArray(value.properties) ? value.properties as Properties : undefined;
	const wall = (value: string) => value.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)?.[0] ?? (/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00` : '');
	const spent = (value: string) => { const match = value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?$/); return match && (match[1] || match[2]) ? String(Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0)) : ''; };
	const geo = (card: Properties) => one(card.latitude) && one(card.longitude) ? `geo:${one(card.latitude)},${one(card.longitude)}` : '';
	/** Who or what a property names: the text itself, or a nested card's name. */
	const named = (value: Json | undefined) => typeof value === 'string' ? value.trim() : one(inner(value)?.name);
	const address = (card: Properties) => { for (const key of ['street-address', 'locality', 'region', 'country-name']) put(key, one(card[key])); };
	/** A citation is a bare address or an h-cite. */
	const cited = (value: Json | undefined) => {
		const cite = inner(value);
		if (typeof value === 'string') put('cite-url', value);
		else if (cite) { put('cite-name', one(cite.name)); put('cite-author', named(cite.author?.[0])); put('cite-url', one(cite.url)); }
		return cite;
	};

	const content = properties.content?.[0];
	if (typeof content === 'string') { fields.content = content; fields.format = properties['p3k-content-type']?.[0] === 'text/markdown' ? 'markdown' : 'text'; }
	else if (content && typeof content === 'object' && !Array.isArray(content) && typeof content.html === 'string') { fields.content = content.html; fields.format = 'html'; }
	put('category', list(properties.category).join(', '));
	const history = properties[VERSION_HISTORY]?.[0];
	if (history === true || history === 'true' || history === false || history === 'false') fields[VERSION_HISTORY] = String(history);
	for (const key of ['name', 'summary', 'featured', 'in-reply-to', 'bookmark-of', 'like-of', 'repost-of', 'rsvp', 'read-status', 'yield']) put(key, one(properties[key]));
	const photos = (properties.photo ?? []).map(photo => typeof photo === 'string' ? { url: photo, alt: '' } : photo && typeof photo === 'object' && !Array.isArray(photo) && typeof photo.value === 'string' ? { url: photo.value, alt: typeof photo.alt === 'string' ? photo.alt : '' } : undefined).filter(photo => !!photo);
	if (photos.length) { fields.photo = photos.map(photo => photo.url); fields['photo-alt'] = photos.map(photo => photo.alt); }
	for (const key of ['video', 'audio']) if (list(properties[key]).length) fields[key] = list(properties[key]);
	const where = properties.location?.[0];
	put(kind === 'event' ? 'location-name' : 'location', typeof where === 'string' && kind !== 'event' ? where : named(where));
	put('start', wall(one(properties.start))); put('end', wall(one(properties.end)));

	if (kind === 'review') {
		const item = inner(properties.item?.[0]) ?? {};
		put('item-name', one(item.name)); put('item-url', one(item.url)); put('rating', one(properties.rating));
	}
	if (kind === 'itinerary') fields.legs = (properties.itinerary ?? []).flatMap(value => {
		const leg = inner(value);
		return leg ? [Object.fromEntries(LEG_KEYS.map(key => [key, key === 'departure' || key === 'arrival' ? wall(one(leg[key])) : one(leg[key])])) as unknown as LegFields] : [];
	});
	if (kind === 'quotation') put('quote', named(cited(properties['quotation-of']?.[0])?.content?.[0]));
	if (isCiteKind(kind)) cited(properties[`${kind}-of`]?.[0]);
	if (kind === 'collection') fields.children = (properties.children ?? []).map(child => typeof child === 'string' ? child : one(inner(child)?.url)).filter(Boolean);
	if (kind === 'checkin') {
		const spot = properties.checkin?.[0], card = inner(spot) ?? {};
		put('venue-name', one(card.name)); put('venue-url', typeof spot === 'string' ? spot : one(card.url)); address(card);
		fields.location = geo(card) || undefined;
	}
	if (kind === 'venue') { put('venue-url', one(properties.url)); address(properties); fields.location = geo(properties) || undefined; }
	if (kind === 'exercise') {
		const workout = inner(properties.exercise?.[0]) ?? {};
		put('activity', one(workout.activity)); put('distance', one(workout.distance)); put('duration', spent(one(workout.duration)));
	}
	if (kind === 'recipe') { put('ingredients', list(properties.ingredient).join('\n')); put('duration', spent(one(properties.duration))); }
	if (kind === 'food' || kind === 'drink') put('food-name', one(inner(properties[kind === 'food' ? 'ate' : 'drank']?.[0])?.name));
	return fields;
}

/** Publish through the site's own Micropub endpoint as the signed-in owner. */
export async function publishEntry(config: PublishingConfig, entry: MicropubEntry, dependencies: Dependencies = {}): Promise<string> {
	const micropub = ownerMicropub(config, dependencies, 'create');
	const response = await micropub('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) });
	return response.headers.get('Location') ?? config.me;
}

export interface DraftStoreConfig { owner: string; repo: string; branch: string; token: string; timeZone?: string }
export interface StoredDraft {
	draft: Draft; sha: string;
	/** The file's name in the drafts folder; empty for a draft on the drafts hub. */
	file: string;
	/** The draft's Automerge document as the drafts hub had it, for a draft there. */
	document?: Uint8Array;
}

const DRAFT_FILE = /^[a-z0-9][a-z0-9-]{7,99}\.(?:md|json)$/;
/** How drafts were named while they were JSON files: the UTC day, run together, and eight random characters. */
const LEGACY_ID = /^\d{8}-([a-z0-9]{8})$/;

/**
 * Drafts live as Markdown files with YAML front matter (`draft-file.ts`) in a private GitHub
 * repository, outside the public content repository. A draft's id is its file name without
 * `.md`; new ones start with the day they were made. Files other apps keep there are listed and
 * opened too, except pending edits to a published post (`edits`), which the composer would
 * publish as a second post. JSON drafts from before are still read, and become Markdown when saved.
 */
export function createDraftStore(config: DraftStoreConfig, dependencies: Dependencies = {}) {
	for (const value of [config.owner, config.repo]) if (!/^[\w.-]+$/.test(value) || value === '.' || value === '..') throw new Error('Invalid drafts repository');
	const fetcher = dependencies.fetcher ?? fetch;
	const endpoint = `https://api.github.com/repos/${config.owner}/${config.repo}/contents/drafts`;
	const headers = { Authorization: `Bearer ${config.token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'caseyagollan-publishing' };
	const checked = (id: string) => {
		if (!DRAFT_FILE.test(`${id}.md`)) throw new ProtocolError(404, 'invalid_request', 'Draft not found.');
		return id;
	};
	const call = async (target: string, init: RequestInit = {}) => {
		try { return await fetcher(target, { ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(8000) }); }
		catch { throw new ProtocolError(503, 'temporarily_unavailable', 'The drafts repository could not be reached.'); }
	};
	const unavailable = (response: Response) => new ProtocolError(response.status === 409 || response.status === 422 ? 409 : 503, 'temporarily_unavailable',
		response.status === 409 || response.status === 422 ? 'The draft changed since you opened it. Reload to see the latest version.' : response.status === 404 ? 'The drafts repository was not found, or the token cannot read it.' : 'The drafts repository is unavailable.');
	const decode = (content: string) => new TextDecoder().decode(Uint8Array.from(atob(content.replace(/\s/g, '')), char => char.charCodeAt(0)));
	const encode = (content: string) => btoa(Array.from(new TextEncoder().encode(content), byte => String.fromCharCode(byte)).join(''));
	const ref = `?ref=${encodeURIComponent(config.branch)}`;

	async function readFile(file: string): Promise<StoredDraft | null> {
		const response = await call(`${endpoint}/${file}${ref}`);
		if (response.status === 404) return null;
		if (!response.ok) throw unavailable(response);
		const stored = await response.json() as { sha?: string; content?: string; encoding?: string };
		if (typeof stored.sha !== 'string' || typeof stored.content !== 'string' || stored.encoding !== 'base64') throw unavailable(response);
		const id = file.replace(/\.(?:md|json)$/, '');
		try { return { draft: file.endsWith('.json') ? draftFromLegacyJson(id, decode(stored.content)) : draftFromMarkdown(id, decode(stored.content)), sha: stored.sha, file }; }
		catch { throw new ProtocolError(422, 'invalid_request', 'This draft file is not in a format the composer can open.'); }
	}

	async function names(): Promise<string[]> {
		const response = await call(endpoint + ref);
		if (response.status === 404) {
			// An empty repository has no drafts folder; a missing repository is an error.
			const repo = await call(`https://api.github.com/repos/${config.owner}/${config.repo}`);
			if (repo.ok) return [];
			throw unavailable(repo);
		}
		if (!response.ok) throw unavailable(response);
		return (await response.json() as { name?: string; type?: string }[]).flatMap(entry => entry.type === 'file' && DRAFT_FILE.test(entry.name ?? '') ? [entry.name!] : []);
	}

	async function read(id: string): Promise<StoredDraft | null> {
		const found = await readFile(`${checked(id)}.md`);
		const legacy = found ? null : id.match(LEGACY_ID);
		if (!legacy) return found;
		// An address or an open page from before: the JSON file, or the Markdown file it became.
		const moved = (await names()).find(name => name.endsWith(`-${legacy[1]}.md`));
		return moved ? readFile(moved) : readFile(`${id}.json`);
	}

	/** When a draft file was last committed, or empty when GitHub doesn't say. */
	async function lastCommitted(file: string): Promise<string> {
		try {
			const response = await call(`https://api.github.com/repos/${config.owner}/${config.repo}/commits?path=${encodeURIComponent(`drafts/${file}`)}&sha=${encodeURIComponent(config.branch)}&per_page=1`);
			if (!response.ok) return '';
			const [latest] = await response.json() as { commit?: { committer?: { date?: unknown } } }[];
			const date = latest?.commit?.committer?.date;
			return typeof date === 'string' ? date : '';
		} catch { return ''; }
	}

	async function removeFile(file: string, sha: string, message: string): Promise<void> {
		const response = await call(`${endpoint}/${file}`, { method: 'DELETE', body: JSON.stringify({ message, branch: config.branch, sha }) });
		if (!response.ok && response.status !== 404) throw unavailable(response);
	}

	return {
		read,
		names,
		removeFile,
		/** `skip` leaves files out by name, such as the drafts hub's own snapshots. */
		async list(skip: (file: string) => boolean = () => false): Promise<DraftListing> {
			const drafts = await Promise.all((await names()).filter(name => !skip(name)).slice(0, 100).map(name => readFile(name).catch(() => null)));
			const listed = await Promise.all(drafts.flatMap(item => item && !item.draft.extra?.edits ? [item] : []).map(async item => ({
				id: item.draft.id, kind: item.draft.kind, title: item.draft.title, ...withName(item.draft.fields), ...withTags(draftTags(item.draft.fields)),
				// Quill and Otso write no date: the file's last commit says when it was last saved.
				updated: item.draft.updated || await lastCommitted(item.file)
			})));
			return listed.sort((a, b) => b.updated.localeCompare(a.updated));
		},
		/** `existing` is the draft as it was read, so its file is replaced and what the form has no field for is kept. */
		async save(kind: ComposerKind, fields: ComposerFields, existing?: StoredDraft, _base?: string): Promise<{ id: string; sha: string }> {
			const now = dependencies.now?.() ?? new Date();
			const legacy = existing?.file.endsWith('.json');
			const created = existing ? existing.draft.created : now.toISOString();
			const made = new Date(created);
			const id = existing && !legacy ? existing.draft.id
				: draftFileId(kind, fields, created && !Number.isNaN(made.getTime()) ? made : now, config.timeZone ?? 'America/New_York', existing?.draft.id.match(LEGACY_ID)?.[1] ?? dependencies.id?.() ?? crypto.randomUUID().slice(0, 8));
			const draft: Draft = { id, kind, created, updated: now.toISOString(), title: draftTitle(kind, fields), fields, ...(existing?.draft.extra ? { extra: existing.draft.extra } : {}) };
			const body = draftToMarkdown(draft);
			if (new TextEncoder().encode(body).length > 512 * 1024) invalid('The draft is too large to save.');
			const response = await call(`${endpoint}/${checked(id)}.md`, { method: 'PUT', body: JSON.stringify({ message: `${existing ? 'Update' : 'Save'} draft: ${draft.title}`, branch: config.branch, content: encode(body), ...(existing && !legacy ? { sha: existing.sha } : {}) }) });
			if (!response.ok) throw unavailable(response);
			const result = await response.json() as { content?: { sha?: string } };
			if (existing && legacy) await removeFile(existing.file, existing.sha, `Remove draft saved as Markdown: ${draft.title}`);
			return { id, sha: result.content?.sha ?? '' };
		},
		async remove(stored: StoredDraft): Promise<void> {
			await removeFile(stored.file, stored.sha, `Remove draft: ${stored.draft.title}`);
		}
	};
}

/** Read a urlencoded form body without buffering more than `limit` bytes. */
export async function readForm(request: Request, limit = 512 * 1024): Promise<URLSearchParams> {
	if (request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded') throw new ProtocolError(415, 'invalid_request', 'Submit the post form.');
	const reader = request.body?.getReader();
	const decoder = new TextDecoder();
	let body = '', size = 0;
	if (reader) while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > limit) { await reader.cancel(); throw new ProtocolError(413, 'invalid_request', 'The post is too large to send from this form.'); }
		body += decoder.decode(value, { stream: true });
	}
	return new URLSearchParams(body + decoder.decode());
}

/** Prefill from a bookmarklet or share link, the way Quill's /bookmark and /new accept query parameters. */
export function fieldsFromQuery(kind: ComposerKind, query: URLSearchParams): ComposerFields {
	const fields: ComposerFields = {};
	const pick = (...names: string[]) => names.map(name => query.get(name)).find(value => value?.trim())?.trim();
	const link = pick('url', 'u');
	const key = { bookmark: 'bookmark-of', like: 'like-of', repost: 'repost-of', reply: 'in-reply-to', rsvp: 'in-reply-to', note: 'in-reply-to', issue: 'in-reply-to', quotation: 'cite-url', read: 'cite-url', watch: 'cite-url', listen: 'cite-url', play: 'cite-url', jam: 'cite-url' }[kind as string];
	for (const name of ['bookmark-of', 'like-of', 'repost-of', 'in-reply-to']) { const value = pick(name); if (value) fields[name] = value; }
	if (key && link && !fields[key]) fields[key] = link;
	const title = pick('title', 'name');
	if (title) fields[isCiteKind(kind) || kind === 'quotation' ? 'cite-name' : 'name'] = title;
	const content = pick('content', 'text', 'selection');
	// A quotation bookmarklet sends the selected passage as the quote itself.
	if (content && kind === 'quotation' && !query.has('content')) fields.quote = content;
	else if (content) fields.content = kind === 'bookmark' && !query.has('content') ? `> ${content.replace(/\n/g, '\n> ')}` : content;
	const category = pick('category', 'tags');
	if (category) fields.category = category;
	return fields;
}
