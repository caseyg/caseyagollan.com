import type { OutlineCandidate, OutlineLine } from '$lib/tag-outline';

/** A series part published, part drafted, for the stories. */
export const SAMPLE_SERIES: OutlineLine[] = [
	{ ref: '/2026/12/01/why-i-left/', title: 'Why I left Squarespace', href: '/2026/12/01/why-i-left/', depth: 0 },
	{ ref: 'draft:a1', title: 'What I miss about it', href: '/new/article/?draft=a1', depth: 1, draft: true },
	{ ref: '/2026/12/09/owning-the-words/', title: 'Owning the words', href: '/2026/12/09/owning-the-words/', depth: 0 },
	{ ref: '/tags/micropub/', title: '#Micropub', href: '/tags/micropub/', depth: 1 },
	{ ref: 'draft:a2', title: 'A composer that gets out of the way', href: '/new/article/?draft=a2', depth: 1, draft: true },
	{ ref: 'draft:a3', title: 'What comes back: Webmentions and backfeed', href: '/new/article/?draft=a3', depth: 0, draft: true }
];

/** What else carries the sample tag. */
export const SAMPLE_CANDIDATES: OutlineCandidate[] = [
	{ ref: 'draft:a4', title: 'Tags as a table of contents', href: '/new/article/?draft=a4', draft: true },
	{ ref: '/tags/webmention/', title: '#Webmention', href: '/tags/webmention/' },
	{ ref: '/2026/11/18/bridgy/', title: 'Bridgy, again', href: '/2026/11/18/bridgy/' }
];
