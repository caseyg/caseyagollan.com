import Defuddle from 'defuddle';
import { parseHTML } from 'linkedom';
import { piecesIn, socialLinks, type Passage } from '$lib/table-pieces';
import { renderSocialSnapshotBody, type SocialSnapshot } from '$lib/social-snapshots';
import type { Block } from '$lib/tables';
import { safePublicFetch } from './publishing/public-fetch';
import { readSocialPost } from './publishing/social-snapshots';

const MAX_HTML = 3_000_000;
const TIMEOUT = 10_000;

/** Fetches another site's page, keeps its main text with defuddle, and takes it into paragraphs and pictures. */
/** Public HTTPS hosts only, each redirect checked, and no more than the page limit read. */
const publicPage = ((input: RequestInfo | URL, init?: RequestInit) => safePublicFetch(String(input instanceof Request ? input.url : input), init, fetch, MAX_HTML)) as typeof fetch;

/** A Bluesky post, or what reads as a Mastodon one: their pages are apps, read through their networks instead. */
const SOCIAL_POST = /^https:\/\/(bsky\.app\/profile\/[^/]+\/post\/[a-zA-Z0-9]+|[^/]+\/(@[^/]+|users\/[^/]+\/statuses|web\/statuses)\/\d+)\/?$/;

/** What a saved or freshly read social post leads to: its links, its link card and the posts it quotes. */
export function socialPostPieces(post: SocialSnapshot): Block[] {
	const { document } = parseHTML(`<!doctype html><html><body><div class="body">${renderSocialSnapshotBody(post)}</div></body></html>`);
	const body = document.querySelector('.body');
	return body ? socialLinks(body as unknown as Element, new URL(post.url).origin, false) : [];
}

/** With `passages`, each passage's links are listed into it (see `piecesFrom`). */
export async function remotePagePieces(address: string, fetcher: typeof fetch = publicPage, social: typeof readSocialPost = readSocialPost, passages?: Passage[]): Promise<Block[]> {
	const url = new URL(address);
	if (SOCIAL_POST.test(url.origin + url.pathname)) {
		const post = await social(url.origin + url.pathname.replace(/\/$/, ''));
		if (post) return socialPostPieces(post);
	}
	const response = await fetcher(url.href, {
		headers: { accept: 'text/html,application/xhtml+xml', 'user-agent': 'Mozilla/5.0 (compatible; caseyagollan.com tables)' },
		redirect: 'follow',
		signal: AbortSignal.timeout(TIMEOUT)
	});
	if (!response.ok || !/html/i.test(response.headers.get('content-type') ?? '')) return [];
	const html = (await response.text()).slice(0, MAX_HTML);
	return piecesFromHtml(html, response.url || url.href, passages);
}

/** The pieces of a page's HTML, as defuddle reads its article. */
export function piecesFromHtml(html: string, address: string, passages?: Passage[]): Block[] {
	const { document } = parseHTML(html);
	const article = new Defuddle(document as unknown as Document, { url: address }).parse();
	const { document: body } = parseHTML(`<!doctype html><html><body><article>${article.content}</article></body></html>`);
	const root = body.querySelector('article');
	if (!root) return [];
	const url = new URL(address);
	url.hash = '';
	const title = (article.title || url.hostname.replace(/^www\./, '')).replace(/\s+/g, ' ').trim();
	return piecesIn(root as unknown as Element, root as unknown as Element, { path: url.href, origin: url.origin, title, local: false, passages });
}
