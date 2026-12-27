import type { MentionCounts } from '../webmentions';

const COUNTS = 'https://caseyagollan.com/api/webmentions?counts';

/**
 * Every post's likes, reposts and replies as the live site has them, asked while the site is built, so
 * pages are drawn with them and the line they sit in doesn't move when the browser asks again. Null
 * when the site can't be asked: the counts then appear once the page has them.
 */
export async function liveMentionCounts(fetcher: typeof fetch = fetch): Promise<Record<string, MentionCounts> | null> {
	try {
		const response = await fetcher(COUNTS, { signal: AbortSignal.timeout(5000) });
		return response.ok ? (((await response.json()) as { counts?: Record<string, MentionCounts> | null }).counts ?? null) : null;
	} catch {
		return null;
	}
}
