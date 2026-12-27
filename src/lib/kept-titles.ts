import { titled } from './series-outliner/rows';
import { isDraftRef, type NewTitle, type OutlineCandidate, type OutlineLine } from './tag-outline';

/** Posts renamed in this browser so lately that the site may still be built with the titles before. */
const KEPT_TITLES_KEY = 'titles-saved';
const KEPT_FOR = 15 * 60_000;
type Kept = NewTitle & { at: number };

function read(): Kept[] {
	try {
		const kept = JSON.parse(localStorage.getItem(KEPT_TITLES_KEY) ?? '[]') as Kept[];
		return kept.filter((one) => Date.now() - one.at < KEPT_FOR);
	} catch {
		return [];
	}
}

/** Notes posts just renamed. Drafts are read fresh each time, so they have no need of it. */
export function keepTitles(titles: readonly NewTitle[]) {
	const posts = titles.filter((one) => !isDraftRef(one.ref));
	if (!posts.length) return;
	try {
		localStorage.setItem(KEPT_TITLES_KEY, JSON.stringify([...read().filter((kept) => !posts.some((one) => one.ref === kept.ref)), ...posts.map((one) => ({ ...one, at: Date.now() }))]));
	} catch {
		/* Private browsing: nothing kept. */
	}
}

/** Lines, or what they can link, with the titles their posts were given here lately. */
export function withKeptTitles<T extends OutlineLine | OutlineCandidate>(rows: T[]): T[] {
	const kept = read();
	return kept.length ? titled(rows, kept) : rows;
}
