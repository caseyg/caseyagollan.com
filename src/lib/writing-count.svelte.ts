import { browser } from '$app/environment';

/**
 * What the composers' corner count shows: words, reading time, or nothing.
 * One choice for the whole site, kept in localStorage.
 */

export type WritingCountMode = 'words' | 'time' | 'off';

const KEY = 'writing-count';
const MODES: WritingCountMode[] = ['words', 'time', 'off'];
/** A common adult silent-reading pace for prose. */
export const WORDS_PER_MINUTE = 238;

function initialMode(): WritingCountMode {
	if (!browser) return 'words';
	try {
		const stored = localStorage.getItem(KEY) as WritingCountMode | null;
		if (stored && MODES.includes(stored)) return stored;
	} catch {
		// Storage can be blocked; words it is.
	}
	return 'words';
}

const preference = $state({ mode: initialMode() });

export const writingCount = {
	get mode() {
		return preference.mode;
	},
	set mode(mode: WritingCountMode) {
		preference.mode = mode;
		try {
			localStorage.setItem(KEY, mode);
		} catch {
			// Not remembered, still switched for this visit.
		}
	},
	/** Words, then reading time, then nothing, then words again. */
	next() {
		this.mode = MODES[(MODES.indexOf(preference.mode) + 1) % MODES.length];
	}
};

/** Words a reader will read: Markdown links count their text, not their address; marks and tags don't count. */
export function countWords(text: string): number {
	const readable = text
		.replace(/^---\n[\s\S]*?\n---\n?/, '')
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/<[^>]+>/g, ' ')
		.replace(/https?:\/\/\S+/g, ' ');
	return readable.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-_.]*/gu)?.length ?? 0;
}

/** Whole minutes, at least one for any words at all. */
export function readingMinutes(words: number): number {
	return words ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : 0;
}
