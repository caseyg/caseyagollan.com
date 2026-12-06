/**
 * What the homepage's insight endpoints accept and hand back. Anyone can call them, and what
 * they return is cached for the next visitor, so everything is bounded and checked here.
 */
import { cleanSource } from './graph-curation';
import type { InsightSource } from './insight-types';
import { REPOSITORY_INTRO } from './home-about';

export const MAX_TOPIC = 80;
export const MAX_TOPICS = 24;
export const MAX_INSIGHT = 1_200;
export const MAX_DOCUMENT = 2_500;

/** The bio the homepage starts from in this repository. A bio is only cached when it grew from the starting one or from a cached one. */
export const HOME_BIO = REPOSITORY_INTRO;

/** A topic as the graph names one: a short single line. Null for anything else. */
export function cleanTopic(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const topic = value.replace(/\s+/g, ' ').trim();
	// eslint-disable-next-line no-control-regex
	if (!topic || topic.length > MAX_TOPIC || /[\u0000-\u001f\u007f<>{}`]/.test(topic)) return null;
	return topic;
}

export function cleanTopics(value: unknown, max = MAX_TOPICS): string[] {
	if (!Array.isArray(value)) return [];
	return [...new Set(value.map(cleanTopic).filter((topic): topic is string => !!topic))].slice(0, max);
}

/** Sources a page may link: web addresses only, so a stored `javascript:` link can never be opened. */
export function cleanSources(value: unknown, max = 8): InsightSource[] {
	if (!Array.isArray(value)) return [];
	return value.map(cleanSource).filter((source): source is InsightSource => !!source).slice(0, max);
}

export const insightKey = (topic: string) => `insight:${topic.toLowerCase().trim()}`;

/** A short name for a text, to tell cached bios that grew from different starting texts apart. */
function mark(text: string): string {
	let hash = 0x811c9dc5;
	for (let at = 0; at < text.length; at++) hash = Math.imul(hash ^ text.charCodeAt(at), 0x01000193);
	return (hash >>> 0).toString(36);
}

/**
 * Where the bio rewritten for these topics is cached. Bios that grew from a starting text Casey
 * wrote on the homepage are kept apart from those that grew from the repository's, so editing it
 * never serves a rewrite of the old one.
 */
export const bioKey = (topics: string[], start: string = HOME_BIO) => `bio:${start === HOME_BIO ? '' : `${mark(start)}:`}${topics.toSorted().join(',')}`;
