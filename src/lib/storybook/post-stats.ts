import type { Identity, PeopleMap } from '$lib/people';
import type { StatEntry, StatsData } from '$lib/post-stats';

/** The day the sample is counted back from, so stories never change with the calendar. */
export const SAMPLE_NOW = new Date(2026, 11, 5);

/** A few years of made-up posts, the same on every run: likes most days, writing in bursts. */
export function sampleStats(): StatsData {
	let seed = 7;
	const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
	// Ada has an account on each network, Lin a site of the same name as the handle, and the two Sams go by one name.
	const people = {
		'@ada@example.social': 'https://example.social/@ada',
		'@lin.example.com': 'https://bsky.app/profile/lin.example.com',
		'@sam@example.town': 'https://example.town/@sam',
		'@noor.example.org': 'https://bsky.app/profile/noor.example.org',
		'@ada.bsky.social': 'https://bsky.app/profile/ada.bsky.social',
		'@samuel.example.net': 'https://bsky.app/profile/samuel.example.net',
		'@Ines@example.social': 'https://example.social/@Ines'
	};
	const names = { '@ada@example.social': 'Ada Okafor', '@ada.bsky.social': 'Ada Okafor', '@lin.example.com': 'Lin Wei', '@sam@example.town': 'Sam Rivera', '@samuel.example.net': 'Sam Rivera', '@noor.example.org': 'Noor', '@Ines@example.social': 'Inés Marchetti' };
	const sites = ['lin.example.com', 'github.com/ada', 'paper.example.org'];
	const handles = Object.keys(people);
	const tags = ['indieweb', 'readinggroup', 'cooperative', 'research'];
	const entries: StatEntry[] = [];
	for (let day = 0; day < 1500; day += 1 + Math.floor(random() * 3)) {
		const date = new Date(SAMPLE_NOW.getTime() - day * 86_400_000);
		const d = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
		// A quiet stretch, so the charts and strips have a gap to show.
		if (day > 700 && day < 860) continue;
		const roll = random();
		const network = random() < 0.6 ? 'mastodon' : 'bluesky';
		if (roll < 0.62) entries.push({ d, t: 'like', w: 0, s: 1, n: [network], a: handles[Math.floor(random() ** 2 * handles.length)] });
		else if (roll < 0.74) entries.push({ d, t: 'repost', w: 0, s: 1, n: [network], a: handles[Math.floor(random() * handles.length)] });
		else {
			const type = roll < 0.86 ? 'note' : roll < 0.93 ? 'reply' : roll < 0.97 ? 'photo' : roll < 0.99 ? 'bookmark' : 'article';
			const words = type === 'article' ? 600 + Math.floor(random() * 1400) : 8 + Math.floor(random() ** 2 * 180);
			entries.push({
				d,
				t: type,
				w: words,
				n: random() < 0.8 ? ['bluesky', 'mastodon'] : ['mastodon'],
				h: `/${d.replaceAll('-', '/')}/sample-${entries.length}/`,
				l: type === 'article' ? `An article about ${tags[entries.length % tags.length]}` : `A ${type} that begins with a few of its own words and runs on`,
				...(type === 'photo' || random() < 0.15 ? { p: 1 as const } : {}),
				...(random() < 0.2 ? { g: [tags[Math.floor(random() * tags.length)]] } : {}),
				...(type === 'note' && random() < 0.08 ? { q: 1 as const } : {}),
				...(type === 'reply' ? { a: handles[Math.floor(random() * handles.length)] } : {}),
				...(type === 'bookmark' ? { o: sites[Math.floor(random() * sites.length)] } : {}),
				// Some first posted elsewhere, and some articles partly an AI's words.
				...(entries.length % 5 === 1 ? { f: 'm' as const } : entries.length % 5 === 3 ? { f: 'b' as const } : {}),
				...(type === 'article' && entries.length % 2 ? { r: Math.floor(words * 0.4) } : {}),
				// Mostly afternoons and late evenings.
				u: ((random() < 0.6 ? 13 + Math.floor(random() * 5) : 21 + Math.floor(random() * 4)) % 24) * 60 + Math.floor(random() * 4) * 15,
				...(type === 'photo' ? (({ i, x }) => ({ i, x }))({ i: 1 + Math.floor(random() * 3), x: random() < 0.85 ? 3 : Math.floor(random() * 2) }) : {}),
				...(random() < 0.25 ? { k: [sites[Math.floor(random() * sites.length)], 'example.edu'].slice(0, 1 + Math.floor(random() * 2)) } : {})
			});
		}
	}
	// Described pictures can't outnumber pictures.
	for (const entry of entries) if (entry.i) entry.x = Math.min(entry.i, entry.x ?? 0);
	return { entries, people, names, words: sampleWords(), tagNames: { indieweb: 'IndieWeb', readinggroup: 'readinggroup', cooperative: 'cooperative', research: 'research' } };
}

/** The sample's people as an owner might have grouped them: Ada's two accounts and her GitHub as one person. */
export const samplePeople = (): PeopleMap => ({ people: [{ id: 'ada-okafor', name: 'Ada Okafor', members: ['@ada@example.social', '@ada.bsky.social', 'github.com/ada'] }] });

/** What the editor offers beyond the accounts the posts answer: sites the sample links to, most first, and accounts followed. */
export const sampleMore = (): Identity[] => [
	{ id: 'paper.example.org', label: 'paper.example.org', href: 'https://paper.example.org', count: 0, links: 31 },
	{ id: 'lin.example.com', label: 'lin.example.com', href: 'https://lin.example.com', count: 0, links: 12 },
	{ id: 'github.com/noor', label: 'github.com/noor', href: 'https://github.com/noor', count: 0, links: 3 },
	{ id: '@noor@example.town', label: '@noor@example.town', name: 'Noor', href: 'https://example.town/@noor', count: 0 },
	{ id: '@mika.example.dev', label: '@mika.example.dev', name: 'Mika Tanaka', href: 'https://bsky.app/profile/mika.example.dev', count: 0 },
	{ id: '@mika@example.social', label: '@mika@example.social', name: 'Mika Tanaka', href: 'https://example.social/@mika', count: 0 }
];

/** What the sample's years say: made-up words, the same on every run. */
function sampleWords(): StatsData['words'] {
	const pool = ['cooperative', 'reading', 'indieweb', 'garden', 'archive', 'library', 'notes', 'zine', 'bicycle', 'protocol', 'teaching', 'printing', 'weather', 'walking', 'kitchen', 'meeting', 'website', 'feeds', 'drafts', 'bookshelf', 'studio', 'tomatoes', 'syllabus', 'neighbors'];
	const words: NonNullable<StatsData['words']> = {};
	for (const [index, year] of ['2023', '2024', '2025', '2026'].entries()) {
		const top = pool.map((word, at) => [word, Math.max(2, 30 - ((at * 7 + index * 5) % 29))] as [string, number]).sort((a, b) => b[1] - a[1]);
		words[year] = {
			top,
			months: Array.from({ length: 12 }, (_, month) => ((month + index) % 3 ? pool[(month * 5 + index) % pool.length] : null)),
			distinct: 900 + index * 140,
			once: 520 + index * 60,
			onceSome: ['infrastructure', 'collaboratively', 'unremarkable', 'hyperlinked', 'considering', 'bookbinding'],
			emoji: [['🫶', 7 + index], ['🌱', 3], ['📚', 2], ['🎈', 1]],
			fresh: index ? pool.slice(index * 4, index * 4 + 6) : [],
			asked: 9 + index * 6,
			questions: [
				['Is anybody keeping a zine library in their building?', '/2026/11/02/zine-library/'],
				['What would a syllabus look like if the neighbors wrote it??', '/2026/10/19/syllabus/'],
				['Do tomatoes count as an archive?', '/2026/09/07/tomatoes/'],
				['Why does every protocol end up needing a meeting?', '/2026/06/21/protocol/'],
				['Who is this bookshelf for, a year from now, when nobody remembers why these were together?', '/2026/03/14/bookshelf/']
			],
			asides: 12 + index * 9,
			doubled: 3 + index * 2,
			stretched: [2 + index, ['alllllmost', 'soooo', 'hiiii'].slice(0, 1 + index)],
			shouted: [1 + index, ['LOVE', 'ALL', 'FEELING'].slice(0, 1 + index)],
			seen: index % 2 ? [] : [['window', 14], ['table', 11], ['street', 9], ['paper', 8], ['hands', 7], ['shelf', 6], ['bicycle', 5], ['garden', 5], ['sign', 4], ['night', 3]]
		};
	}
	return words;
}
