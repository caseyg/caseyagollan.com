/**
 * The social copies of a post as they are written by hand: one shared copy, or one per network,
 * each a post or a thread. Shared by the composer, the syndicate page and the server that checks them.
 */
import { characterCount, type SocialService } from './social-text';
import { maxThreadPosts } from './social-thread';
import { NETWORK_LIMITS } from './syndication-template';

/** A network a copy goes to, with the characters one of its posts holds. */
export interface CopyNetwork { service: SocialService; name: string; limit: number }
export const COPY_NETWORKS: Record<SocialService, CopyNetwork> = {
	bluesky: { service: 'bluesky', name: 'Bluesky', limit: NETWORK_LIMITS.bluesky.characters },
	mastodon: { service: 'mastodon', name: 'Mastodon', limit: NETWORK_LIMITS.mastodon.characters }
};
/** Each network's thread, one entry per post. */
export type CopyThreads = Partial<Record<SocialService, string[]>>;

/** The networks behind syndicate-to addresses, in the order the copies are shown: the shorter limit first. */
export function copyNetworks(targets: string[]): CopyNetwork[] {
	return (['bluesky', 'mastodon'] as const).filter(service => targets.some(uid => uid.replace(/\/$/, '').endsWith(`/${service}`))).map(service => COPY_NETWORKS[service]);
}

/**
 * How one copy is measured for the networks it reaches. A shared copy counts as the network it
 * is closest to outgrowing would count it, against the shortest limit.
 */
export function copyMeasure(reach: CopyNetwork[]) {
	const limit = Math.min(...reach.map(network => network.limit));
	const count = (text: string) => Math.max(0, ...reach.map(network => characterCount(text, network.service) * limit / network.limit));
	return { limit, count, fits: (text: string) => count(text) <= limit };
}

/**
 * The networks with room left for a content warning: Mastodon counts one toward each post's
 * characters, so its limit shrinks by the warning's length.
 */
export function withWarnings(networks: CopyNetwork[], warnings: Partial<Record<SocialService, string>> = {}): CopyNetwork[] {
	return networks.map(network => warnings[network.service] ? { ...network, limit: Math.max(1, network.limit - characterCount(warnings[network.service]!, network.service)) } : network);
}

/** The form fields a copy is sent in: the shared one, and each network's own. */
export const SHARED_COPY_FIELD = 'syndication-thread';
export const copyField = (service: SocialService) => `${SHARED_COPY_FIELD}-${service}`;
type CopyFields = Partial<Record<string, unknown>>;
const posts = (value: unknown) => (Array.isArray(value) ? value : []).filter((item): item is string => typeof item === 'string').map(text => text.replace(/\r\n?/g, '\n'));

/**
 * The copies a form holds, as the composer edits them: nothing when none was written; otherwise
 * each network's thread and whether they are one shared text.
 */
export function copiesFromFields(fields: CopyFields): { threads: Record<SocialService, string[]>; linked: boolean } | null {
	const shared = posts(fields[SHARED_COPY_FIELD]), bluesky = posts(fields[copyField('bluesky')]), mastodon = posts(fields[copyField('mastodon')]);
	if (!shared.length && !bluesky.length && !mastodon.length) return null;
	const linked = !bluesky.length && !mastodon.length;
	const fallback = shared.length ? shared : bluesky.length ? bluesky : mastodon;
	return { linked, threads: { bluesky: [...(bluesky.length ? bluesky : fallback)], mastodon: [...(mastodon.length ? mastodon : fallback)] } };
}

/** What a post stores: a `shared` copy, or a network's own, each without blank posts. */
export type StoredCopies = Partial<Record<'shared' | SocialService, string[]>>;
export function storedCopies(fields: CopyFields, networks: CopyNetwork[]): StoredCopies {
	const copies: StoredCopies = {};
	const kept = (value: unknown) => posts(value).map(text => text.trim()).filter(Boolean);
	const shared = kept(fields[SHARED_COPY_FIELD]);
	if (shared.length) copies.shared = shared;
	for (const { service } of networks) {
		const own = kept(fields[copyField(service)]);
		if (own.length) copies[service] = own;
	}
	return copies;
}

const encoder = new TextEncoder();
/** Why the copies can't go out to these networks; empty when they can. */
export function copyProblems(copies: StoredCopies, networks: CopyNetwork[]): string[] {
	const problems: string[] = [];
	for (const network of networks) {
		const thread = copies[network.service] ?? copies.shared;
		if (!thread) continue;
		if (thread.length > maxThreadPosts) problems.push(`A ${network.name} thread can have at most ${maxThreadPosts} posts.`);
		else if (thread.some(text => characterCount(text, network.service) > network.limit || encoder.encode(text).length > NETWORK_LIMITS[network.service].bytes))
			problems.push(thread.length > 1 ? `Each ${network.name} post can have at most ${network.limit} characters.` : `The ${network.name} post can have at most ${network.limit} characters.`);
	}
	return problems;
}

const BLOCKS = new Set(['P', 'DIV', 'LI', 'BR', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'PRE', 'SECTION', 'ARTICLE', 'TR']);
/** A post's rendered HTML as the plain text a social copy starts from. Browser only. */
export function copyTextFromHtml(html: string): string {
	const read = (node: Node): string => {
		if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
		if (node.nodeType !== Node.ELEMENT_NODE) return '';
		const element = node as Element;
		const text = [...element.childNodes].map(read).join('');
		if (element.tagName === 'LI') return `- ${text.trim()}\n`;
		return BLOCKS.has(element.tagName) ? `${text}\n` : text;
	};
	return read(new DOMParser().parseFromString(html, 'text/html').body).replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
