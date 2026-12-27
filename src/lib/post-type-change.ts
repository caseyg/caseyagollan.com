import { COMPOSER_KINDS, COPY_FIELDS, type ComposerFields, type ComposerKind } from './composer-kinds';

/**
 * Changing a post from one type to another: where each thing typed into the composer goes in the
 * new type's form. Everything is carried that has a place; what has none is put in the text where
 * that reads sensibly (a title as a first line, a quotation as a block quote) or left out, and
 * either way `notes` says so, a sentence each, for the question asked before the change is made.
 * A change with no notes needs no question.
 */
export interface TypeChange { fields: ComposerFields; notes: string[] }

const CITES = ['read', 'watch', 'listen', 'play', 'jam'] as const;
const cite = (extra: string[] = []) => ['cite-name', 'cite-author', 'cite-url', ...extra];
const ADDRESS = ['street-address', 'locality', 'region', 'country-name'];
/** The form fields each type has beyond the ones every type shares (text, tags, slug, date). */
export const OWN: Record<ComposerKind, string[]> = {
	note: ['in-reply-to'], article: ['name', 'summary', 'featured'], reply: ['in-reply-to'], quotation: ['quote', ...cite()], issue: ['in-reply-to', 'name'],
	bookmark: ['bookmark-of', 'name'], like: ['like-of'], repost: ['repost-of'], rsvp: ['in-reply-to', 'rsvp'], collection: ['name', 'children'],
	photo: [], video: ['video'], audio: ['audio', 'name'],
	checkin: ['venue-name', 'venue-url', ...ADDRESS], venue: ['name', 'venue-url', ...ADDRESS], event: ['name', 'start', 'end', 'location-name'], itinerary: ['legs'],
	read: cite(['read-status']), watch: cite(), listen: cite(), play: cite(), jam: cite(),
	review: ['item-name', 'item-url', 'rating', 'name'], food: ['food-name'], drink: ['food-name'],
	exercise: ['activity', 'distance', 'duration'], recipe: ['name', 'ingredients', 'yield', 'duration']
};
/** The field that names the post, or the thing it is about. */
export const TITLE: Partial<Record<ComposerKind, string>> = {
	article: 'name', issue: 'name', bookmark: 'name', collection: 'name', audio: 'name', event: 'name', venue: 'name', recipe: 'name',
	review: 'item-name', food: 'food-name', drink: 'food-name', checkin: 'venue-name', quotation: 'cite-name',
	...Object.fromEntries(CITES.map(kind => [kind, 'cite-name']))
};
/** The field holding the address the post is about. A collection's links are handled apart. */
export const LINK: Partial<Record<ComposerKind, string>> = {
	note: 'in-reply-to', reply: 'in-reply-to', rsvp: 'in-reply-to', issue: 'in-reply-to', bookmark: 'bookmark-of', like: 'like-of', repost: 'repost-of',
	quotation: 'cite-url', review: 'item-url', checkin: 'venue-url', venue: 'venue-url',
	...Object.fromEntries(CITES.map(kind => [kind, 'cite-url']))
};
/** Types with a free location: a place's name, or coordinates. */
const LOCATED = new Set<ComposerKind>(['note', 'photo', 'article', 'reply', 'food', 'drink', 'review', 'video', 'audio', 'exercise']);
/** Places themselves: named by their title, with coordinates in `location`. */
const PLACES = new Set<ComposerKind>(['checkin', 'venue']);
const NO_PHOTOS = new Set<ComposerKind>(['like', 'repost', 'video', 'audio']);
const hasText = (kind: ComposerKind) => kind !== 'like';
/** What a note calls each field that has nowhere to go. */
export const NAMES: Record<string, string> = {
	summary: 'summary', rsvp: 'RSVP', start: 'start time', end: 'end time', rating: 'rating', 'read-status': 'reading status', 'cite-author': 'author',
	activity: 'activity', distance: 'distance', duration: 'duration', yield: 'yield', name: 'headline', quote: 'quotation'
};

const text = (value: unknown) => typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '';
const list = (value: unknown) => (Array.isArray(value) ? value : []).filter((item): item is string => typeof item === 'string' && !!item.trim());
const isGeo = (value: string) => value.startsWith('geo:');
const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const counted = (count: number, one: string, many: string) => count === 1 ? `The ${one} is removed.` : `${count} ${many} are removed.`;

/** A piece folded into the text, written for the text's format. */
type Fold = { line: string } | { quote: string; by?: string } | { items: string[] };
function written(fold: Fold, format: string): string {
	if (format === 'html') {
		if ('line' in fold) return `<p>${escape(fold.line)}</p>`;
		if ('items' in fold) return `<ul>${fold.items.map(item => `<li>${escape(item)}</li>`).join('')}</ul>`;
		return `<blockquote><p>${escape(fold.quote).replace(/\n/g, '<br>')}</p>${fold.by ? `<p>— ${escape(fold.by)}</p>` : ''}</blockquote>`;
	}
	if ('line' in fold) return fold.line;
	if ('items' in fold) return fold.items.map(item => `- ${item}`).join('\n');
	return [...fold.quote.split('\n'), ...(fold.by ? ['', `— ${fold.by}`] : [])].map(line => line ? `> ${line}` : '>').join('\n');
}

/** A block quote the text opens with, taken out of it: what a quotation's own field holds. */
function leadingQuote(content: string): { quote: string; rest: string } | undefined {
	const lines = content.split('\n');
	let end = 0;
	while (end < lines.length && /^>/.test(lines[end])) end++;
	if (!end) return;
	const quote = lines.slice(0, end).map(line => line.replace(/^> ?/, '')).join('\n').trim();
	return quote ? { quote, rest: lines.slice(end).join('\n').trim() } : undefined;
}

export function convertFields(from: ComposerKind, to: ComposerKind, source: ComposerFields): TypeChange {
	if (from === to) return { fields: source, notes: [] };
	const fields: ComposerFields = {};
	const notes: string[] = [];
	const used = new Set<string>();
	const take = (key: string | undefined) => { if (!key) return ''; used.add(key); return text(source[key]); };
	const format = text(source.format) || (from === 'article' ? 'markdown' : 'text');
	/** Folded in above and below what was written. */
	const before: Fold[] = [], after: Fold[] = [];
	const body = hasText(to);

	for (const key of ['category', 'slug', 'published'] as const) if (text(source[key])) fields[key] = text(source[key]);
	if (to !== 'like' && to !== 'repost' && list(source['syndicate-to']).length) {
		fields['syndicate-to'] = list(source['syndicate-to']);
		for (const key of COPY_FIELDS) if (list(source[key]).length) fields[key] = list(source[key]);
	}

	// The title, the address and the place each have at most one field in a type.
	// A stored post can carry a title its type has no field for; it is still the post's title.
	let title = take(TITLE[from]) || (OWN[from].includes('name') ? '' : take('name'));
	const titleName = PLACES.has(from) ? 'place' : from === 'food' || from === 'drink' ? 'name' : 'title';
	const links = from === 'collection' ? (used.add('children'), list(source.children)) : [take(LINK[from])].filter(Boolean);
	const where = take('location');
	const geo = isGeo(where) ? where : '';
	let place = from === 'event' ? take('location-name') : geo ? '' : where;

	if (PLACES.has(to)) {
		// A place is named by where the post was, if it said; otherwise by its title.
		const name = place || title;
		if (name) fields[TITLE[to]!] = name;
		if (place) place = ''; else title = '';
		if (geo) fields.location = geo;
	} else if (TITLE[to]) {
		if (title) fields[TITLE[to]!] = title;
		title = '';
	} else if (title && PLACES.has(from) && LOCATED.has(to)) {
		fields.location = title;
		title = '';
		if (geo) notes.push('The coordinates are removed.');
	}
	if (title) {
		if (body) { before.push({ line: title }); notes.push(`The ${titleName} becomes the first line of the text.`); }
		else notes.push(`The ${titleName} is removed.`);
	}

	if (!PLACES.has(to) && !fields.location) {
		if (LOCATED.has(to)) { if (where || place) fields.location = where || place; }
		else if (to === 'event') {
			if (place) fields['location-name'] = place;
			else if (geo) notes.push('The coordinates are removed.');
		} else if (where || place) notes.push('The location is removed.');
	}

	if (to === 'collection') { if (links.length) fields.children = links; }
	else {
		// A stored post may already hold the new type's own address (a note given a like-of); that one stands.
		const own = LINK[to] && !OWN[from].includes(LINK[to]!) ? take(LINK[to]) : '';
		const [first, ...rest] = own ? [own, ...links] : links;
		if (LINK[to]) { if (first) fields[LINK[to]!] = first; }
		else if (first) rest.unshift(first);
		if (rest.length) {
			if (body) { after.push(rest.length === 1 ? { line: rest[0] } : { items: rest }); notes.push(rest.length === 1 ? 'The link moves to the end of the text.' : `${first && LINK[to] ? 'The other' : 'The'} ${rest.length} links become a list at the end of the text.`); }
			else notes.push(counted(rest.length, 'link', 'links'));
		}
	}

	// A quotation leaving its own type is kept as a block quote, with who said it.
	const quote = take('quote');
	if (quote && to !== 'quotation') {
		const by = OWN[to].includes('cite-author') ? '' : take('cite-author');
		if (body) { before.push({ quote, ...(by ? { by } : {}) }); notes.push('The quotation becomes a block quote in the text.'); }
		else notes.push('The quotation is removed.');
	}
	const ingredients = take('ingredients').split('\n').map(line => line.replace(/^[-*•]\s*/, '').trim()).filter(Boolean);
	if (ingredients.length) {
		if (to === 'recipe') fields.ingredients = ingredients.join('\n');
		else if (body) { before.push({ items: ingredients }); notes.push('The ingredients become a list in the text.'); }
		else notes.push('The ingredients are removed.');
	}
	used.add('legs');
	const legs = (source.legs ?? []).length;
	if (legs) { if (to === 'itinerary') fields.legs = source.legs; else notes.push(counted(legs, 'leg of the trip', 'legs of the trip')); }

	// Whatever else the old type had goes to the same field of the new one, when it has it.
	let address = false;
	for (const key of OWN[from]) {
		if (used.has(key)) continue;
		const many = key === 'video' || key === 'audio';
		const value = many ? list(source[key]) : text(source[key]);
		if (!value.length) continue;
		if (OWN[to].includes(key) && fields[key] === undefined) fields[key] = value;
		else if (ADDRESS.includes(key)) address = true;
		// The picture itself stays in the text.
		else if (key === 'featured') notes.push('It no longer has a main image.');
		else if (many) notes.push(key === 'video' ? counted(value.length, 'video', 'videos') : counted(value.length, 'recording', 'recordings'));
		else notes.push(`The ${NAMES[key] ?? key} is removed.`);
	}
	if (address) notes.push('The address is removed.');
	// Likewise anything else of the new type's that the post already holds.
	for (const key of OWN[to]) {
		if (used.has(key) || OWN[from].includes(key) || fields[key] !== undefined) continue;
		const value = key === 'video' || key === 'audio' || key === 'children' ? list(source[key]) : text(source[key]);
		if (value.length) fields[key] = value;
	}

	const photos = list(source.photo);
	if (photos.length) {
		if (NO_PHOTOS.has(to)) notes.push(counted(photos.length, 'photo', 'photos'));
		else { fields.photo = source.photo as string[]; if (source['photo-alt']) fields['photo-alt'] = source['photo-alt']; }
	}

	let content = text(source.content);
	if (to === 'quotation' && from !== 'quotation' && !fields.quote && format !== 'html') {
		const opening = leadingQuote(content);
		if (opening) { fields.quote = opening.quote; content = opening.rest; }
	}
	if (body) {
		const whole = [...before.map(fold => written(fold, format)), content, ...after.map(fold => written(fold, format))].filter(Boolean).join('\n\n');
		if (whole) fields.content = whole;
		fields.format = format;
	} else if (content) notes.push('The text is removed.');
	return { fields, notes };
}

/** The question a change with notes is asked under. */
export const changeQuestion = (to: ComposerKind) => `Change to ${COMPOSER_KINDS[to].label}?`;
