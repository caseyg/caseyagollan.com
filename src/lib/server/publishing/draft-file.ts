import { isMap, parseDocument, stringify } from 'yaml';
import { COMPOSER_KINDS, LEG_KEYS, isComposerKind, type ComposerFields, type ComposerKind, type LegFields } from '../../composer-kinds';
import type { Json } from './document';

/*
 * A composer draft as a file: Markdown with YAML front matter, the body being the post's words.
 * The keys are the ones Casey's other apps write to the same repository (quill-native's
 * `DraftExport`: type, title, target, tags, slug, published, location, syndicate-to, html, fields,
 * legs, attachments, edits, site), so a draft started in one opens in the other. Keys this form
 * has no field for are kept as they are and written back on save.
 */

export interface Draft {
	id: string; kind: ComposerKind; created: string; updated: string; title: string; fields: ComposerFields;
	/** Front matter the composer has no field for, written back untouched. */
	extra?: Record<string, Json>;
}

/** The address a post answers, which the file calls `target`, by post type. */
const TARGETS: Partial<Record<ComposerKind, string>> = { note: 'in-reply-to', reply: 'in-reply-to', rsvp: 'in-reply-to', issue: 'in-reply-to', bookmark: 'bookmark-of', like: 'like-of', repost: 'repost-of' };
/** Form fields with a key of their own at the top of the front matter; every other one goes under `fields`. */
const OWN = new Set(['content', 'format', 'name', 'category', 'slug', 'published', 'location', 'photo', 'photo-alt', 'video', 'audio', 'children', 'syndicate-to', 'legs']);
const KNOWN = new Set(['type', 'title', 'target', 'tags', 'slug', 'published', 'location', 'syndicate-to', 'html', 'fields', 'legs', 'attachments', 'children', 'created', 'updated']);
const MEDIA_TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', heic: 'image/heic', svg: 'image/svg+xml', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg' };

const string = (value: unknown) => typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
const strings = (value: unknown) => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]).map(string).filter(Boolean);
const record = (value: unknown): Record<string, Json> | undefined => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, Json> : undefined;
const lines = (value: string) => value.replace(/\r\n?/g, '\n');

function mediaType(url: string, family: 'image' | 'video' | 'audio'): string {
	const type = MEDIA_TYPES[url.split(/[?#]/)[0].split('.').pop()?.toLowerCase() ?? ''];
	return type?.startsWith(family) ? type : family;
}

/** A short label for the drafts list. */
export function draftTitle(kind: ComposerKind, fields: ComposerFields): string {
	const first = [fields.name, fields['item-name'], fields['food-name'], fields['cite-name'], fields['venue-name'], fields.quote, fields.activity, fields.content, fields['photo-alt']?.find(alt => alt.trim()), fields['bookmark-of'], fields['in-reply-to'], fields['like-of'], fields['repost-of'], fields.legs?.[0] && `${fields.legs[0].origin} → ${fields.legs[0].destination}`]
		.map(value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '').find(Boolean);
	return first ? (first.length > 80 ? `${first.slice(0, 79)}…` : first) : `Untitled ${COMPOSER_KINDS[kind].label.toLowerCase()}`;
}

/** Lowercase ASCII words joined by hyphens, as quill-native names its files. */
export function fileSlug(value: string): string {
	return value.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50).replace(/^-+|-+$/g, '');
}

/** The calendar day of an instant in a time zone, as YYYY-MM-DD. */
export function localDay(instant: Date, timeZone: string): string {
	try { return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant); }
	catch { return instant.toISOString().slice(0, 10); }
}

/**
 * A new draft's file name without `.md`: the day it was created, its title (or its type, since
 * a name taken from the body would go stale with each edit), and a few random characters.
 */
export function draftFileId(kind: ComposerKind, fields: ComposerFields, created: Date, timeZone: string, random: string): string {
	return `${localDay(created, timeZone)}-${fileSlug(string(fields.name)) || kind}-${random}`;
}

export function draftToMarkdown(draft: Draft): string {
	const { front, body } = draftToFront(draft);
	return `---\n${stringify(front, { lineWidth: 0 })}---\n${body ? `\n${body}\n` : ''}`;
}

/** A draft as front matter and body, the parts of its file (and of its document on the drafts hub). */
export function draftToFront(draft: Draft): { front: Record<string, Json>; body: string } {
	const { kind, fields } = draft;
	const text = (key: string) => lines(string(fields[key])).trim();
	const front: Record<string, Json> = { type: kind };
	const put = (key: string, value: Json | undefined) => { if (value !== undefined && value !== '' && !(Array.isArray(value) && !value.length)) front[key] = value; };
	const target = TARGETS[kind];
	put('title', text('name'));
	if (target) put('target', text(target));
	put('tags', string(fields.category).split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean));
	put('slug', text('slug'));
	put('published', text('published'));
	put('location', text('location'));
	put('syndicate-to', strings(fields['syndicate-to']));
	const format = fields.format === 'html' || fields.format === 'text' ? fields.format : 'markdown';
	if (format === 'html') front.html = true;
	const rest: Record<string, Json> = {};
	for (const key of Object.keys(fields).sort()) {
		if (OWN.has(key) || key === target || typeof fields[key] !== 'string' || !text(key)) continue;
		rest[key] = text(key);
	}
	if (format === 'markdown') rest['p3k-content-type'] = 'text/markdown';
	if (Object.keys(rest).length) front.fields = rest;
	put('legs', (fields.legs ?? []).map(leg => Object.fromEntries(LEG_KEYS.flatMap(key => string(leg[key]).trim() ? [[key, string(leg[key]).trim()]] : []))).filter(leg => Object.keys(leg).length));
	const alts = strings(fields['photo-alt']?.map(alt => alt || ' '));
	const attachments: Json[] = [
		...strings(fields.photo).map((url, index) => ({ type: mediaType(url, 'image'), ...(alts[index]?.trim() ? { alt: alts[index].trim() } : {}), url })),
		...strings(fields.video).map(url => ({ type: mediaType(url, 'video'), url })),
		...strings(fields.audio).map(url => ({ type: mediaType(url, 'audio'), url })),
		...(Array.isArray(draft.extra?.attachments) ? draft.extra.attachments : [])
	];
	put('attachments', attachments);
	put('children', strings(fields.children));
	for (const [key, value] of Object.entries(draft.extra ?? {})) if (!KNOWN.has(key)) front[key] = value;
	put('created', draft.created);
	put('updated', draft.updated);
	return { front, body: lines(string(fields.content)).replace(/^\n+|\s+$/g, '') };
}

/** Reads a draft file, whichever app wrote it. Throws when it is not a draft the composer can open. */
export function draftFromMarkdown(id: string, markdown: string): Draft {
	const match = markdown.match(/^﻿?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
	if (!match) throw new Error('No front matter');
	const yaml = parseDocument(match[1], { schema: 'core', uniqueKeys: true });
	if (yaml.errors.length || !isMap(yaml.contents)) throw new Error('Invalid front matter');
	return draftFromFront(id, yaml.toJS({ maxAliasCount: 0 }) as Record<string, Json>, markdown.slice(match[0].length));
}

/** A draft from its front matter and body. Throws when it is not a draft the composer can open. */
export function draftFromFront(id: string, front: Record<string, Json>, markdown: string): Draft {
	const kind = front.type;
	if (typeof kind !== 'string' || !isComposerKind(kind)) throw new Error('Unknown post type');
	const fields: ComposerFields = {};
	const put = (key: string, value: string) => { if (value) fields[key] = value; };
	const other = record(front.fields) ?? {};
	for (const [key, value] of Object.entries(other)) if (key !== 'p3k-content-type' && !OWN.has(key)) put(key, string(value));
	put('name', string(front.title));
	const target = TARGETS[kind];
	if (target) put(target, string(front.target));
	put('category', strings(front.tags).join(', '));
	put('slug', string(front.slug));
	// The form's date field holds wall-clock time; another app may have written an offset after it.
	put('published', string(front.published).match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)?.[0] ?? '');
	put('location', string(front.location));
	if (strings(front['syndicate-to']).length) fields['syndicate-to'] = strings(front['syndicate-to']);
	const legs = (Array.isArray(front.legs) ? front.legs : []).flatMap(leg => record(leg) ? [Object.fromEntries(LEG_KEYS.map(key => [key, string(record(leg)![key])])) as unknown as LegFields] : []);
	if (legs.length) fields.legs = legs;
	if (strings(front.children).length) fields.children = strings(front.children);
	// Only a file that is already on the web can go in the form; one kept beside the draft stays as it is.
	const kept: Json[] = [], photos: { url: string; alt: string }[] = [];
	for (const item of Array.isArray(front.attachments) ? front.attachments : []) {
		const attachment = record(item), url = string(attachment?.url), type = string(attachment?.type);
		if (!/^https?:\/\//.test(url)) kept.push(item);
		else if (type.startsWith('video')) fields.video = [...(fields.video ?? []), url];
		else if (type.startsWith('audio')) fields.audio = [...(fields.audio ?? []), url];
		else photos.push({ url, alt: string(attachment?.alt) });
	}
	if (photos.length) { fields.photo = photos.map(photo => photo.url); fields['photo-alt'] = photos.map(photo => photo.alt); }
	const body = lines(markdown).replace(/^\n+|\s+$/g, '');
	if (body) fields.content = body;
	fields.format = front.html === true ? 'html' : other['p3k-content-type'] === 'text/markdown' ? 'markdown' : 'text';
	const extra: Record<string, Json> = Object.fromEntries(Object.entries(front).filter(([key]) => !KNOWN.has(key)));
	if (kept.length) extra.attachments = kept;
	const day = id.match(/^\d{4}-\d{2}-\d{2}(?=-)/)?.[0] ?? '';
	const created = string(front.created) || day, updated = string(front.updated) || created;
	return { id, kind, created, updated, title: draftTitle(kind, fields), fields, ...(Object.keys(extra).length ? { extra } : {}) };
}

/** A draft from before drafts were Markdown: the form's fields in a JSON file. */
export function draftFromLegacyJson(id: string, json: string): Draft {
	const stored = JSON.parse(json) as { version?: unknown; id?: unknown; kind?: unknown; created?: unknown; updated?: unknown; fields?: unknown };
	if (stored?.version !== 1 || stored.id !== id || typeof stored.kind !== 'string' || !isComposerKind(stored.kind) || !record(stored.fields)) throw new Error('Not a draft');
	const fields = stored.fields as ComposerFields;
	return { id, kind: stored.kind, created: string(stored.created), updated: string(stored.updated), title: draftTitle(stored.kind, fields), fields };
}
