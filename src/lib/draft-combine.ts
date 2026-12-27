import { COPY_FIELDS, type ComposerFields, type ComposerKind } from './composer-kinds';
import { convertFields, LINK, NAMES, OWN, TITLE } from './post-type-change';

/**
 * Two drafts made one, as when one is dropped onto the other in the drafts list: the one dropped
 * on keeps its place and type, and the other's title, tags, text, photos and links go after its
 * own. Where only one value can stand (a slug, a date) the draft dropped on keeps its own, and
 * `notes` says so, a sentence each, for the question asked before anything is saved.
 */
export interface DraftParts { kind: ComposerKind; fields: ComposerFields }
export interface Combined extends DraftParts { notes: string[] }

const text = (value: unknown) => typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
const list = (value: unknown) => (Array.isArray(value) ? value : []) as string[];
/** Kept beside a type's own fields, whatever the type. */
const SETTINGS = ['ai-attribution', 'version-history'];
/** What stands between two values of a field that holds words. */
const JOINED: Record<string, string> = { summary: ' ', quote: '\n\n', ingredients: '\n', 'cite-author': ', ', content: '\n\n' };
const CALLED: Record<string, string> = { ...NAMES, featured: 'main image', published: 'date', 'ai-attribution': 'AI attribution', 'version-history': 'version history setting', 'location-name': 'place', 'country-name': 'country', locality: 'city', 'street-address': 'street address' };
/** Values that say nothing to a reader. */
const UNSAID = new Set(['featured', ...SETTINGS]);

/** Two titles as one; the same title twice is said once. */
export function joinTitles(first: string, second: string): string {
	if (!first || !second || first.toLowerCase() === second.toLowerCase()) return first || second;
	return `${first} / ${second}`;
}

/** Every tag of both, once each, in the case it first came in. */
export function joinTags(first: readonly string[], second: readonly string[]): string[] {
	const tags = new Map<string, string>();
	for (const raw of [...first, ...second]) {
		const tag = raw.trim().replace(/^#/, '');
		if (tag && !tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag);
	}
	return [...tags.values()];
}

/** The type two drafts become: the first's, unless the second is an article joining a note, or the first is a like, which has no text. */
export function combinedKind(into: ComposerKind, from: ComposerKind): ComposerKind {
	return into === 'like' || (into === 'note' && from === 'article') ? from : into;
}

/** `from` added to the end of `into`. */
export function combineDrafts(into: DraftParts, from: DraftParts): Combined {
	const kind = combinedKind(into.kind, from.kind);
	const converted = [into, from].map(draft => {
		const { fields, notes } = convertFields(draft.kind, kind, draft.fields);
		const settings = Object.fromEntries(SETTINGS.flatMap(key => text(draft.fields[key]) ? [[key, text(draft.fields[key])]] : []));
		return { fields: { ...fields, ...settings } as ComposerFields, notes };
	});
	const [first, second] = converted.map(one => one.fields);
	const fields: ComposerFields = { ...first };
	const notes = [...new Set(converted.flatMap(one => one.notes))];
	const done = new Set(['format', 'photo-alt']);

	const title = TITLE[kind];
	// A review names both what it is of and itself.
	for (const key of new Set([title, 'name'])) {
		if (!key) continue;
		done.add(key);
		const joined = joinTitles(text(first[key]), text(second[key]));
		if (joined) fields[key] = joined;
	}

	done.add('category');
	const tags = joinTags(text(first.category).split(','), text(second.category).split(','));
	if (tags.length) fields.category = tags.join(', ');

	// The address each is about: one field holds one, so another goes in the text.
	const link = LINK[kind];
	let address = '';
	if (link) {
		done.add(link);
		const [mine, theirs] = [text(first[link]), text(second[link])];
		if (mine || theirs) fields[link] = mine || theirs;
		if (mine && theirs && mine !== theirs) {
			if (kind === 'like') notes.push('The second link is removed.');
			else { address = theirs; notes.push('The second link moves to the text.'); }
		}
	}

	// Alt texts are matched to photos by place.
	if (list(first.photo).length || list(second.photo).length) {
		done.add('photo');
		fields.photo = [first, second].flatMap(one => list(one.photo));
		fields['photo-alt'] = [first, second].flatMap(one => list(one.photo).map((_, index) => list(one['photo-alt'])[index] ?? ''));
	}
	done.add('syndicate-to');
	const targets = [...new Set([...list(first['syndicate-to']), ...list(second['syndicate-to'])])];
	if (targets.length) fields['syndicate-to'] = targets;
	for (const key of ['video', 'audio', 'children', ...COPY_FIELDS]) {
		done.add(key);
		const both = [...list(first[key]), ...list(second[key])];
		if (both.length) fields[key] = both;
	}
	done.add('legs');
	const legs = [...(first.legs ?? []), ...(second.legs ?? [])];
	if (legs.length) fields.legs = legs;

	// Different formats meet in Markdown, which holds both plain text and HTML.
	const formats = [first, second].filter(one => text(one.content)).map(one => text(one.format) || 'text');
	const format = new Set(formats).size > 1 ? 'markdown' : formats[0] ?? (text(first.format) || text(second.format));
	if (format) fields.format = format;
	done.add('content');
	const link2 = address && format === 'html' ? `<p>${address.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>` : address;
	const content = [text(first.content), link2, text(second.content)].filter(Boolean).join(JOINED.content);
	if (content) fields.content = content;

	for (const key of new Set([...Object.keys(second), ...OWN[kind]])) {
		if (done.has(key)) continue;
		const mine = text(first[key]), theirs = text(second[key]);
		if (!theirs || mine === theirs) continue;
		if (!mine) fields[key] = theirs;
		else if (JOINED[key]) fields[key] = mine + JOINED[key] + theirs;
		else notes.push(UNSAID.has(key) ? `The ${CALLED[key]} stays the same.` : `The ${CALLED[key] ?? key} stays “${mine}”.`);
	}
	return { kind, fields, notes };
}
