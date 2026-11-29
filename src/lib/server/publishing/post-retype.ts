import { COMPOSER_KINDS, isComposerKind, type ComposerFields, type ComposerKind } from '../../composer-kinds';
import { POST_TYPE_PLURALS } from '../../posts-types';
import { convertFields } from '../../post-type-change';
import { ProtocolError, type Fetcher } from './auth';
import { entryFromFields, fieldsFromProperties } from './composer';
import type { Properties } from './document';
import type { PublishingConfig } from './micropub';
import { editorOperations, ownerMicropub, postSource, type EditorFields } from './post-editor';

interface Dependencies { fetcher?: Fetcher; now?: () => Date }

/**
 * Properties that say what type a post is and hold that type's own details. A change of type
 * rewrites only these; the date, status, tags, syndication and everything else stay as stored.
 */
const TYPE_PROPERTIES = ['content', 'p3k-content-type', 'name', 'summary', 'in-reply-to', 'bookmark-of', 'like-of', 'repost-of', 'rsvp', 'start', 'end', 'location',
	'item', 'rating', 'best', 'worst', 'itinerary', 'quotation-of', 'children', 'photo', 'video', 'audio', 'checkin', 'latitude', 'longitude',
	'street-address', 'locality', 'region', 'country-name', 'read-of', 'watch-of', 'listen-of', 'play-of', 'jam-of', 'read-status', 'exercise', 'ingredient', 'yield', 'duration', 'ate', 'drank'];
const FOLDER_KINDS: Record<string, ComposerKind> = Object.fromEntries(Object.keys(COMPOSER_KINDS).map(kind => [POST_TYPE_PLURALS[kind], kind as ComposerKind]));

/** The type a stored post is filed as, when it is one the post-type menu offers. */
export function storedKind(path: string | undefined): ComposerKind | undefined {
	return path ? FOLDER_KINDS[path.split('/')[0]] : undefined;
}

/**
 * The Micropub update that turns a stored post of one type into another: its properties are read
 * as the composer's form would hold them, carried over as the composer carries them
 * (`convertFields`), and written back as that type. Only what the change itself alters is sent, so
 * a property the form holds more coarsely than the post does (a location, a photo) is left alone.
 */
export function retypeOperations(properties: Properties, from: ComposerKind, to: ComposerKind, timeZone: string): { replace?: Properties; delete?: string[]; fields: ComposerFields } {
	const typed = fieldsFromProperties(from, properties);
	const { fields } = convertFields(from, to, typed);
	const next = entryFromFields(to, fields, timeZone).properties;
	// What the post's own type would write for it, to tell what the change altered from what the form merely holds differently.
	let same: Properties = properties;
	try { same = entryFromFields(from, typed, timeZone).properties; } catch { /* A stored post need not pass the composer's checks. */ }
	const replace: Properties = {};
	const remove: string[] = [];
	for (const key of TYPE_PROPERTIES) {
		// Only what the old type's form accounted for is taken away; a stray property it never showed stays.
		if (next[key] === undefined) { if (properties[key] !== undefined && (same[key] !== undefined || key === 'name')) remove.push(key); continue; }
		if (JSON.stringify(next[key]) !== JSON.stringify(same[key]) && JSON.stringify(next[key]) !== JSON.stringify(properties[key])) replace[key] = next[key];
	}
	return { ...(Object.keys(replace).length ? { replace } : {}), ...(remove.length ? { delete: remove } : {}), fields };
}

/**
 * Saves the editor's form and changes the post's type in one Micropub update, so the post is
 * never left half changed: the form's edits are worked out first (`editorOperations`), the type
 * change is worked out on the post as those edits leave it, and both are sent together with
 * `mp-post-type`, which files the post under the new type. Its address, date and status stay as
 * they are, unless the form itself changes the slug or status. Answers the post's address.
 */
export async function retypeEditorPost(config: PublishingConfig, url: string, revision: string, submitted: EditorFields, to: string, dependencies: Dependencies = {}): Promise<string> {
	if (!isComposerKind(to)) throw new ProtocolError(400, 'invalid_request', 'Unknown post type.');
	const micropub = ownerMicropub(config, dependencies);
	const current = await postSource(micropub, url);
	if (!revision || revision !== current.revision) throw new ProtocolError(412, 'invalid_request', 'The post changed since you opened it. Reload to edit the latest version.');
	const from = storedKind(current.path);
	if (!from) throw new ProtocolError(409, 'invalid_request', 'This post’s type cannot be changed here.');
	const edits = editorOperations(current.properties, submitted);
	const edited: Properties = { ...current.properties, ...edits.replace };
	for (const key of edits.delete ?? []) delete edited[key];
	const change = retypeOperations(edited, from, to, config.timeZone);
	const replace: Properties = { ...edits.replace, ...change.replace };
	for (const key of change.delete ?? []) delete replace[key];
	const remove = [...new Set([...(edits.delete ?? []), ...(change.delete ?? [])])].filter(key => replace[key] === undefined && current.properties[key] !== undefined);
	const slug = submitted.slug?.trim();
	const moving = !!slug && slug !== decodeURIComponent(new URL(url).pathname.split('/')[4] ?? '');
	const response = await micropub('', { method: 'POST', headers: { 'Content-Type': 'application/json', 'If-Match': revision }, body: JSON.stringify({
		action: 'update', url, ...(Object.keys(replace).length ? { replace } : {}), ...(remove.length ? { delete: remove } : {}), 'mp-post-type': [to], ...(moving ? { 'mp-slug': [slug] } : {})
	}) });
	return moving ? response.headers.get('Location') ?? url : url;
}
