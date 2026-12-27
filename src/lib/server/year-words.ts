// What Casey's own posts say, year by year: the words behind the Words layer of /posts/stats/.
// Worked out when the site is built, so the page carries a few dozen words a year, not the posts.

import type { Post } from '../posts-types';
import type { YearWords } from '../post-stats';

/** Words too common to say anything about a year. */
const COMMON = new Set(
	`a about above after again against all almost also am an and any are aren't around as at be because been before being below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each even ever every few for from further get gets getting got had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself him himself his how how's however i i'd i'll i'm i've if in into is isn't it it's its itself just let's like made make makes many may me might more most much must mustn't my myself new no nor not now of off on once one only or other ought our ours ourselves out over own really same see she she'd she'll she's should shouldn't so some still such than that that's the their theirs them themselves then there there's these they they'd they'll they're they've thing things think this those though through to too two under until up upon us use used very via want was wasn't way we we'd we'll we're we've well were weren't what what's when when's where where's whether which while who who's whom why why's will with without won't would wouldn't yeah yes yet you you'd you'll you're you've your yours yourself yourselves also lot lots via amp nbsp http https www com org net html`.split(
		/\s+/
	)
);

const WORD = /[\p{L}][\p{L}'’-]*[\p{L}]|\b\d{4}\b/gu;
const EMOJI = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*/gu;
const TOP = 40;
const ONCE_SOME = 6;
const EMOJI_MOST = 12;

/** The words a reader reads in a post: no markup, addresses, mentions or code. */
function plainWords(post: Post): string {
	return `${post.title ?? ''} ${post.content}`
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, ' ')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/https?:\/\/\S+/g, ' ')
		.replace(/\b(IMG|DSC|DSCN|PXL|VID)_\w+/gi, ' ')
		.replace(/(^|\s)@[\w.@-]+/g, ' ')
		.replace(/[\w.-]+\.(com|org|net|edu|io|social|app|website|wiki)\b\S*/gi, ' ')
		.replace(/&[a-z#0-9]+;/gi, ' ');
}

/** A word as it is counted: lower case, straight apostrophes, without a possessive. */
const key = (word: string) => word.toLowerCase().replaceAll('’', "'").replace(/'s$/, '').replace(/-+$/, '');

/** One `YearWords` per year that has posts. `posts` are Casey's own: nothing liked or reposted. */
export function yearWords(posts: Post[]): Record<string, YearWords> {
	const years = new Map<string, { months: Map<string, number[]>; emoji: Map<string, number> }>();
	for (const post of posts) {
		const year = post.date.slice(0, 4);
		const month = +post.date.slice(5, 7) - 1;
		if (!/^\d{4}$/.test(year) || !(month >= 0 && month < 12)) continue;
		const held = years.get(year) ?? { months: new Map<string, number[]>(), emoji: new Map<string, number>() };
		years.set(year, held);
		const text = plainWords(post);
		for (const found of text.match(WORD) ?? []) {
			const word = key(found);
			if (word.length < 3 || COMMON.has(word) || COMMON.has(word.replace(/'.*$/, ''))) continue;
			const counts = held.months.get(word) ?? Array<number>(12).fill(0);
			counts[month]++;
			held.months.set(word, counts);
		}
		for (const emoji of text.match(EMOJI) ?? []) held.emoji.set(emoji, (held.emoji.get(emoji) ?? 0) + 1);
	}
	const out: Record<string, YearWords> = {};
	for (const [year, { months, emoji }] of years) {
		const totals = [...months].map(([word, counts]) => [word, counts.reduce((sum, count) => sum + count, 0)] as [string, number]);
		const once = totals.filter(([, count]) => count === 1).map(([word]) => word);
		const active = Array.from({ length: 12 }, (_, month) => [...months.values()].some((counts) => counts[month])).filter(Boolean).length;
		out[year] = {
			top: totals
				.filter(([, count]) => count > 1)
				.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
				.slice(0, TOP),
			months: Array.from({ length: 12 }, (_, month) => monthWord(months, month, active)),
			distinct: totals.length,
			once: once.length,
			// Long single words, not phrases strung together with hyphens.
			onceSome: once
				.filter((word) => !word.includes('-'))
				.sort((a, b) => b.length - a.length || a.localeCompare(b))
				.slice(0, ONCE_SOME),
			emoji: [...emoji].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, EMOJI_MOST)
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
