import type { OutlineCandidate, OutlineLine } from '$lib/tag-outline';

/** A series part published, part drafted, for the stories. */
export const SAMPLE_SERIES: OutlineLine[] = [
	{ ref: '/2026/12/01/why-i-left/', title: 'Why I left Squarespace', named: 'Why I left Squarespace', href: '/2026/12/01/why-i-left/', depth: 0 },
	{ ref: 'draft:a1', title: 'What I miss about it', named: 'What I miss about it', href: '/new/article/?draft=a1', depth: 1, draft: true },
	{ ref: '/2026/12/09/owning-the-words/', title: 'Owning the words', named: 'Owning the words', href: '/2026/12/09/owning-the-words/', depth: 0 },
	{ ref: '/tags/micropub/', title: '#Micropub', href: '/tags/micropub/', depth: 1 },
	{ ref: 'draft:a2', title: 'A composer that gets out of the way', named: 'A composer that gets out of the way', href: '/new/article/?draft=a2', depth: 1, draft: true },
	{ ref: 'draft:a3', title: 'What comes back: Webmentions and backfeed', named: 'What comes back: Webmentions and backfeed', href: '/new/article/?draft=a3', depth: 0, draft: true }
];

/** What a line of the sample series can link: what carries its tag, and other things. */
export const SAMPLE_POOL: OutlineCandidate[] = [
	{ ref: 'draft:a4', title: 'Tags as a table of contents', named: 'Tags as a table of contents', href: '/new/article/?draft=a4', draft: true, kind: 'draft', tags: ['making a website'] },
	{ ref: 'draft:a5', title: 'Poem town', named: 'Poem town', href: '/new/article/?draft=a5', draft: true, kind: 'draft', tags: ['e-ink'] },
	{ ref: 'draft:a6', title: 'Favorite slop of 2026', named: 'Favorite slop of 2026', href: '/new/article/?draft=a6', draft: true, kind: 'draft', tags: ['ai'] },
	{ ref: '/2026/11/18/bridgy/', title: 'Bridgy, again', named: 'Bridgy, again', href: '/2026/11/18/bridgy/', kind: 'post', tags: ['making a website'] },
	{ ref: '/2026/12/06/stealing-fonts/', title: 'Stealing fonts from AI labs', named: 'Stealing fonts from AI labs', href: '/2026/12/06/stealing-fonts/', kind: 'post', tags: ['ai'] },
	{ ref: '/tags/webmention/', title: '#Webmention', href: '/tags/webmention/', kind: 'tag', tags: ['making a website'] },
	{ ref: '/tags/e-ink/', title: '#e-ink', href: '/tags/e-ink/', kind: 'series' },
	{ ref: '/tags/ai/', title: '#ai', href: '/tags/ai/', kind: 'series' },
	{ ref: '/tags/otso/', title: '#otso', href: '/tags/otso/', kind: 'tag' }
];

/** Every series in one document, each under its name (depth -1). */
export const SAMPLE_EVERY_SERIES: OutlineLine[] = [
	{ ref: '/tags/making a website/', title: '#Making a website', href: '/tags/making%20a%20website/', depth: -1 },
	...SAMPLE_SERIES,
	{ ref: '/tags/e-ink/', title: '#e-ink', href: '/tags/e-ink/', depth: -1 },
	{ ref: '/2026/12/26/thinking-out-loud/', title: 'Thinking out loud about Daylight Computer, e-ink, and paper', named: 'Thinking out loud about Daylight Computer, e-ink, and paper', href: '/2026/12/26/thinking-out-loud/', depth: 0 },
	{ ref: 'draft:a5', title: 'Poem town', named: 'Poem town', href: '/new/article/?draft=a5', depth: 0, draft: true },
	{ ref: '', title: 'Reading in the sun', depth: 1 }
];
