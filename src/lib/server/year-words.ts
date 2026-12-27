// What Casey's own posts say, year by year: the words behind the year layers of /posts/stats/.
// Worked out when the site is built, so the page carries a few dozen words a year, not the posts.
//
// "Casey's own" is meant strictly here. Words an AI wrote (a post stated as entirely an AI's, a run
// marked <ai>) and words quoted from someone else (a blockquote) are not Casey's voice, and a year's
// words, questions and habits are read without them.

import { aiLevel } from '../authorship';
import { getPostPermalink, type Post } from '../posts-types';
import type { YearWords } from '../post-stats';

/** Words too common to say anything about a year. */
const COMMON = new Set(
	`a about above after again against all almost also am an and any are aren't around as at be because been before being below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each even ever every few for from further get gets getting got had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself him himself his how how's however i i'd i'll i'm i've if in into is isn't it it's its itself just let's like made make makes many may me might more most much must mustn't my myself new no nor not now of off on once one only or other ought our ours ourselves out over own really same see she she'd she'll she's should shouldn't so some still such than that that's the their theirs them themselves then there there's these they they'd they'll they're they've thing things think this those though through to too two under until up upon us use used very via want was wasn't way we we'd we'll we're we've well were weren't what what's when when's where where's whether which while who who's whom why why's will with without won't would wouldn't yeah yes yet you you'd you'll you're you've your yours yourself yourselves lot lots amp nbsp http https www com org net html`.split(
		/\s+/
	)
);

/** Words a description of a picture leans on whatever it shows. */
const DESCRIBING = new Set(
	`seen showing shows shown photo photograph picture image view close closeup front behind beside against above below under over through around among inside outside next near left right top bottom side background foreground small large long tall little big another someone something several many their there`.split(
		/\s+/
	)
);

const WORD = /[\p{L}][\p{L}'’-]*[\p{L}]/gu;
const EMOJI = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*/gu;
const TOP = 40;
const FRESH = 10;
const ONCE_SOME = 6;
const EMOJI_MOST = 12;
const QUESTIONS = 24;
const HABIT_WORDS = 8;
const SEEN = 30;

/** The post's text as Casey wrote it: without an AI's words or anyone's quoted. Still Markdown or HTML. */
export function ownWriting(post: Post): string {
	if (aiLevel(post.properties?.['ai-attribution']?.[0]) === 'slop') return '';
	return `${post.title ?? ''}\n\n${post.content}`
		.replace(/<ai\b[^>]*>[\s\S]*?<\/ai>/gi, ' ')
		.replace(/<blockquote\b[\s\S]*?<\/blockquote>/gi, ' ')
		.replace(/^[ \t]*(?:>|\\>|&gt;).*$/gm, ' ');
}

/** Words a reader reads: no markup, addresses, mentions, file names or code. Line breaks are kept. */
function plain(text: string): string {
	return text
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/`[^`\n]*`/g, ' ')
		.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
		.replace(/<(?:br|\/p|\/li|\/h\d)\b[^>]*>/gi, '\n')
		.replace(/<[^>]+>/g, ' ')
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, ' ')
		.replace(/\[@[^\]]*\]\([^)]*\)/g, ' ')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/https?:\/\/\S+/g, ' ')
		.replace(/\b(IMG|DSC|DSCN|PXL|VID)_\w+/gi, ' ')
		.replace(/(^|\s)@[\w.@-]+/g, ' ')
		.replace(/[\w.-]+\.(com|org|net|edu|io|social|app|website|wiki)\b\S*/gi, ' ')
		.replace(/&(amp|quot|apos|lt|gt|nbsp|#\d+|#x[0-9a-f]+);/gi, (_, name: string) => ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' })[name.toLowerCase()] ?? ' ')
		.replace(/\\([\\`*_{}[\]()#+\-.!~>])/g, '$1');
}

/** A word as it is counted: lower case, straight apostrophes, without a possessive. */
const key = (word: string) => word.toLowerCase().replaceAll('’', "'").replace(/'s$/, '').replace(/-+$/, '');
const counted = (word: string) => word.length >= 3 && !COMMON.has(word) && !COMMON.has(word.replace(/'.*$/, ''));

/** A letter held three times or more: "soooo", "hiiiiii". Not "www" or a Roman numeral. */
const STRETCHED = /(\p{L})\1{2,}/iu;
const isStretched = (word: string) => STRETCHED.test(word) && !/^(www+|i+|x+|z+|m+|a+|o+)$/i.test(word) && new Set(word.toLowerCase()).size > 1;

/** The questions in a text: each from where its sentence starts to its question marks. */
function questionsIn(text: string): string[] {
	const found: string[] = [];
	const lines = text.split(/\n+/);
	// Only a post's own opening may start small ("is there a coffee shop…"); later, a small start is the tail of a sentence.
	const opening = lines.find((line) => line.trim());
	for (const line of lines) {
		// Without a mark there is nothing to find, and looking takes the pattern a while on a long line.
		if (!line.includes('?')) continue;
		for (const match of line.matchAll(/[^.!?…\n]*(?:[.!…](?=\S)[^.!?…\n]*)*\?+(?:!+\?*)?[)"”’]*/g)) {
			const partway = match.index > 0 || found.length > 0 || line !== opening;
			let question = match[0]
				.replace(/^[\s)\]"”’*_#:;,–—-]+/, '')
				.replace(/[*_]{1,3}([^*_]+)[*_]{1,3}/g, '$1')
				.replace(/\s+/g, ' ')
				.trim();
			const opens = question.split('(').length - 1;
			const closes = question.split(')').length - 1;
			if (opens > closes && question.startsWith('(')) question = question.slice(1);
			else if (opens > closes) continue;
			if (closes > opens) question = question.replace(/\)+$/, '');
			// A mark inside a closing aside ("…notes (not yet?)") questions the aside, not the sentence.
			if (/\?+\)+$/.test(question)) continue;
			// A lone "??" or a few characters is a reaction, not a question; a very long one is a run-on paragraph.
			if (!(partway && /^\p{Ll}/u.test(question)) && question.length >= 14 && question.length <= 220 && (question.match(/\p{L}{2,}/gu)?.length ?? 0) >= 3) found.push(question);
		}
	}
	return found;
}

interface Held {
	months: Map<string, number[]>;
	emoji: Map<string, number>;
	questions: [string, string, string][];
	asked: number;
	asides: number;
	doubled: number;
	stretched: Map<string, number>;
	caps: Map<string, number>;
	seen: Map<string, number>;
}

/** One `YearWords` per year that has posts. `posts` are Casey's own: nothing liked or reposted. */
export function yearWords(posts: Post[]): Record<string, YearWords> {
	const years = new Map<string, Held>();
	/** Every word in lower case as it was ever written small, so a word in capitals can be told from an acronym. */
	const writtenSmall = new Set<string>();
	for (const post of posts) {
		const year = post.date.slice(0, 4);
		const month = +post.date.slice(5, 7) - 1;
		if (!/^\d{4}$/.test(year) || !(month >= 0 && month < 12)) continue;
		const held: Held = years.get(year) ?? { months: new Map(), emoji: new Map(), questions: [], asked: 0, asides: 0, doubled: 0, stretched: new Map(), caps: new Map(), seen: new Map() };
		years.set(year, held);
		const bump = (map: Map<string, number>, word: string) => map.set(word, (map.get(word) ?? 0) + 1);

		// What the pictures show, in the words that describe them.
		for (const photo of post.photo ?? []) {
			for (const word of new Set((photo.alt ?? '').match(WORD)?.map(key) ?? [])) if (counted(word) && word.length >= 4 && !DESCRIBING.has(word)) bump(held.seen, word);
		}

		const text = plain(ownWriting(post));
		for (const found of text.match(WORD) ?? []) {
			const word = key(found);
			if (found === found.toLowerCase()) writtenSmall.add(word);
			if (isStretched(found)) bump(held.stretched, found.toLowerCase());
			else if (found.length >= 3 && found === found.toUpperCase() && /^[A-Z]+$/.test(found)) bump(held.caps, found);
			if (!counted(word) || isStretched(found)) continue;
			const counts = held.months.get(word) ?? Array<number>(12).fill(0);
			counts[month]++;
			held.months.set(word, counts);
		}
		for (const emoji of text.match(EMOJI) ?? []) bump(held.emoji, emoji);
		held.asides += text.match(/\([^()]{3,}\)/g)?.length ?? 0;
		held.doubled += text.match(/[?!]{2,}/g)?.length ?? 0;
		const asked = questionsIn(text);
		held.asked += asked.length;
		for (const question of asked) held.questions.push([question, getPostPermalink(post), post.date]);
	}

	const totals = new Map([...years].map(([year, { months }]) => [year, new Map([...months].map(([word, counts]) => [word, counts.reduce((sum, count) => sum + count, 0)]))]));
	const sizes = new Map([...totals].map(([year, words]) => [year, [...words.values()].reduce((sum, count) => sum + count, 0)]));
	const out: Record<string, YearWords> = {};
	for (const [year, held] of years) {
		const mine = totals.get(year)!;
		const size = sizes.get(year)!;
		// Everything Casey wrote in the other years, to weigh this year's words against.
		const others = [...totals].filter(([other]) => other !== year);
		const otherSize = others.reduce((sum, [other]) => sum + sizes.get(other)!, 0);
		const elsewhere = (word: string) => others.reduce((sum, [, words]) => sum + (words.get(word) ?? 0), 0);
		const earlier = (word: string) => others.some(([other, words]) => other < year && words.has(word));
		const hasEarlier = others.some(([other]) => other < year && sizes.get(other)! > 0);
		// How much more a word was used this year than Casey's other years would predict: the words that are this year's.
		const lean = (word: string, count: number) => count * Math.log((count / size + 1 / (size + otherSize + 1)) / ((elsewhere(word) + 0.5) / (otherSize + 1)));
		const repeated = [...mine].filter(([, count]) => count > 1);
		const once = [...mine].filter(([, count]) => count === 1).map(([word]) => word);
		const active = Array.from({ length: 12 }, (_, month) => [...held.months.values()].some((counts) => counts[month])).filter(Boolean).length;
		const most = (map: Map<string, number>) => [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
		// A word in capitals is shouted when Casey also writes it small somewhere; otherwise it is a name or an acronym.
		const shouted = most(new Map([...held.caps].filter(([word]) => writtenSmall.has(key(word)))));
		out[year] = {
			top: (otherSize ? repeated.map(([word, count]) => [word, count, lean(word, count)] as const).filter(([, , score]) => score > 0) : repeated.map(([word, count]) => [word, count, count] as const))
				.sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0]))
				.slice(0, TOP)
				.map(([word, count]): [string, number] => [word, count])
				.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
			fresh: hasEarlier
				? repeated
						.filter(([word]) => !earlier(word))
						.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
						.slice(0, FRESH)
						.map(([word]) => word)
				: [],
			months: Array.from({ length: 12 }, (_, month) => monthWord(held.months, month, active)),
			distinct: mine.size,
			once: once.length,
			// Long single words, not phrases strung together with hyphens.
			onceSome: once
				.filter((word) => !word.includes('-'))
				.sort((a, b) => b.length - a.length || a.localeCompare(b))
				.slice(0, ONCE_SOME),
			emoji: most(held.emoji).slice(0, EMOJI_MOST),
			asked: held.asked,
			// The newest first; of many, the ones that say the most.
			questions: held.questions
				.sort((a, b) => b[2].localeCompare(a[2]))
				// A post sent to two places asks its question once.
				.filter(([text], index, all) => all.findIndex(([other]) => other.slice(-40) === text.slice(-40)) === index)
				.slice(0, QUESTIONS)
				.map(([text, href]): [string, string] => [text, href]),
			asides: held.asides,
			doubled: held.doubled,
			stretched: [[...held.stretched.values()].reduce((sum, count) => sum + count, 0), [...held.stretched.keys()].sort((a, b) => b.length - a.length || a.localeCompare(b)).slice(0, HABIT_WORDS)],
			shouted: [shouted.reduce((sum, [, count]) => sum + count, 0), shouted.slice(0, HABIT_WORDS).map(([word]) => word)],
			seen: most(new Map([...held.seen].filter(([, count]) => count > 2))).slice(0, SEEN)
		};
	}
	return out;
}

/**
 * The word that belongs to a month: used there at least twice, and weighed by how few other months
 * of the year used it at all. A month with no such word has none.
 */
function monthWord(months: Map<string, number[]>, month: number, active: number): string | null {
	let best: { word: string; score: number; count: number } | undefined;
	for (const [word, counts] of months) {
		const count = counts[month];
		if (count < 2) continue;
		const spread = counts.filter(Boolean).length;
		const score = count * Math.log((active + 1) / spread);
		if (score <= 0) continue;
		if (!best || score > best.score || (score === best.score && (count > best.count || (count === best.count && word < best.word)))) best = { word, score, count };
	}
	return best?.word ?? null;
}
