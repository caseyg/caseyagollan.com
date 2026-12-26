import type { Post } from '../posts-types';
import type { StoredMention } from '../webmentions';

export const note: Post = {
	slug: 'storybook-note', type: 'note', date: '2026-01-10T12:00:00-05:00',
	content: 'A small observation about **design**, technology, and working together.',
	contentFormat: 'markdown', category: ['Design', 'Research'], filePath: '',
	syndication: ['https://social.coop/@caseyg/123', 'https://bsky.app/profile/example.com/post/123']
};
export const article: Post = { ...note, type: 'article', title: 'Making space for experimentation', content: 'An introduction to a longer piece about creative practice.\n\n## Start with curiosity\n\nTry something small, learn from it, and share what you find.' };
export const bookmark: Post = { ...note, type: 'bookmark', title: 'School for Poetic Computation', bookmarkOf: 'https://sfpc.study/', content: 'Learning at the intersection of art, code, and community.' };
const savedPost = {
	version: 1 as const, url: 'https://bsky.app/profile/example.com/post/abc', platform: 'bluesky' as const,
	author: { name: 'Example Reader', handle: '@example.com', url: 'https://bsky.app/profile/example.com' },
	published: '2026-01-09T15:30:00-05:00', fetchedAt: '2026-01-10T12:00:00-05:00',
	html: '<p>Research is a way of paying attention together.</p>', images: []
};
export const reply: Post = { ...note, type: 'reply', inReplyTo: savedPost.url, socialSnapshots: [savedPost], content: 'This resonates with how I think about research and creative work.' };
export const photo: Post = { ...note, type: 'photo', photo: [{ url: '/sisu.gif', alt: 'Sisu, an animated illustration' }] };
export const reaction: Post = { ...note, type: 'like', content: '', syndication: [], properties: { 'like-of': [savedPost.url] }, socialSnapshots: [savedPost] };
export const repost: Post = { ...reaction, type: 'repost', properties: { 'repost-of': [savedPost.url] } };
export const unsavedLike: Post = { ...reaction, properties: { 'like-of': ['https://example.com/ideas'] }, socialSnapshots: [] };

/** Webmentions of one post, as `/api/webmentions` returns them. */
const mentionOf = (id: number, kind: StoredMention['kind'], name: string, extra: Partial<StoredMention> = {}): StoredMention => ({
	id, kind, target: '/2026/01/10/storybook-note/', url: `https://social.example/@${name.toLowerCase().replace(/\W/g, '')}/${id}`,
	source: `https://brid.gy/comment/mastodon/${id}`, author: { name, url: `https://social.example/@${name.toLowerCase().replace(/\W/g, '')}`, photo: '' },
	published: '2026-01-11T09:30:00-05:00', ...extra
});
export const webmentions: StoredMention[] = [
	mentionOf(1, 'like', 'Ada Reader'), mentionOf(2, 'like', 'Bo Lin'), mentionOf(3, 'like', 'Chris Park'),
	mentionOf(4, 'repost', 'Dana Ortiz'),
	mentionOf(5, 'reply', 'Eli Moss', { html: '<p>This is how our studio works too. <a href="https://example.com/notes" rel="nofollow ugc noopener" target="_blank">Some notes</a> on it.</p>' }),
	mentionOf(6, 'reply', 'Fran Okafor', { text: 'Thank you for writing this down.' }),
	mentionOf(7, 'mention', 'A blog about tools', { url: 'https://blog.example.org/2026/01/tools', author: { name: '', url: '', photo: '' } })
];
export const longWebmentionReply: StoredMention = mentionOf(8, 'reply', 'Someone With A Very Long Display Name Indeed', {
	html: `<p>${'A long reply that keeps going, with a link to https://example.com/a/very/long/address/that/should/wrap/rather/than/overflow/the/page and more words. '.repeat(3)}</p>`
});

/** A post's Bluesky and Mastodon responses as the site reads them directly, replies nested. */
const nativeOf = (id: number, network: 'bluesky' | 'mastodon', kind: StoredMention['kind'], name: string, extra: Partial<StoredMention> = {}): StoredMention => {
	const handle = name.toLowerCase().replace(/\W/g, '');
	const url = network === 'bluesky' ? `https://bsky.app/profile/${handle}.bsky.social/post/3n${id}` : `https://mastodon.example/@${handle}/${id}`;
	return {
		id, kind, network, target: '/2026/01/10/storybook-note/', url, source: url,
		author: { name, url: network === 'bluesky' ? `https://bsky.app/profile/${handle}.bsky.social` : `https://mastodon.example/@${handle}`, photo: '' },
		published: `2026-01-11T${String(9 + (id % 10)).padStart(2, '0')}:00:00-05:00`, ...extra
	};
};
const nativeReply = (id: number, network: 'bluesky' | 'mastodon', name: string, text: string, parent?: StoredMention) =>
	nativeOf(id, network, 'reply', name, { text, html: `<p>${text}</p>`, ...(parent ? { parent: parent.url } : {}) });
const gia = nativeReply(11, 'bluesky', 'Gia Romero', 'Saving this. Did you write up the setup anywhere?');
const casey = nativeReply(12, 'bluesky', 'Casey Gollan', 'Not yet! It’s mostly a cron and a few JSON files. Happy to share notes.', gia);
const giaAgain = nativeReply(13, 'bluesky', 'Gia Romero', 'Please do 🙏', casey);
const hal = nativeReply(14, 'bluesky', 'Hal Ito', 'Same here. Curious how you handle deleted replies.', casey);
const deep = nativeReply(15, 'bluesky', 'Casey Gollan', 'Each read replaces the stored list, so a deleted reply just drops out.', hal);
const deeper = nativeReply(16, 'bluesky', 'Hal Ito', 'Simple. Nice.', deep);
const ines = nativeReply(17, 'mastodon', 'Inés Silva', 'Boosting for the fediverse folks.');
export const backfeedThread: StoredMention[] = [
	nativeOf(18, 'bluesky', 'like', 'Jo Park'), nativeOf(19, 'bluesky', 'like', 'Kim Lee'), nativeOf(20, 'mastodon', 'like', 'Lou Grant'),
	nativeOf(21, 'mastodon', 'repost', 'Inés Silva'),
	gia, casey, giaAgain, hal, deep, deeper, ines
];

const cite = (properties: Record<string, unknown[]>) => ({ type: ['h-cite'], properties });
/** One post of each IndieWeb type whose details render from its properties. */
export const postTypeExamples: Record<string, Post> = {
	quotation: { ...note, type: 'quotation', content: 'Still the best advice about drafts.', properties: { 'quotation-of': [cite({ content: ['The first draft of anything is just you telling yourself the story.'], author: ['Terry Pratchett'], name: ['A Slip of the Keyboard'], url: ['https://example.org/slip'] })] } },
	rsvp: { ...note, type: 'rsvp', inReplyTo: 'https://example.org/events/indieweb-camp', content: 'See you there!', properties: { rsvp: ['yes'], 'in-reply-to': ['https://example.org/events/indieweb-camp'] } },
	checkin: { ...note, type: 'checkin', content: 'Afternoon coffee.', properties: { checkin: [{ type: ['h-card'], properties: { name: ['Hungry Ghost'], url: ['https://example.org/hungry-ghost'], locality: ['Brooklyn'], region: ['NY'] } }] } },
	venue: { ...note, type: 'venue', microformatType: 'h-card', title: 'The Strand', content: '', properties: { name: ['The Strand'], 'street-address': ['828 Broadway'], locality: ['New York'], region: ['NY'], url: ['https://www.strandbooks.com/'], note: ['18 miles of books.'] } },
	read: { ...note, type: 'read', content: 'A strange, beautiful house of a book.', properties: { 'read-of': [cite({ name: ['Piranesi'], author: ['Susanna Clarke'], uid: ['isbn:9781635575637'] })], 'read-status': ['finished'] } },
	watch: { ...note, type: 'watch', content: '', properties: { 'watch-of': [cite({ name: ['Paris, Texas'], author: ['Wim Wenders'], url: ['https://example.org/paris-texas'] })] } },
	listen: { ...note, type: 'listen', content: '', properties: { 'listen-of': [cite({ name: ['Kind of Blue'], author: ['Miles Davis'] })] } },
	play: { ...note, type: 'play', content: 'Finally finished the Eye of the Universe.', properties: { 'play-of': [cite({ name: ['Outer Wilds'], url: ['https://example.org/outer-wilds'] })] } },
	jam: { ...note, type: 'jam', content: '', properties: { 'jam-of': [cite({ name: ['Heroes'], author: ['David Bowie'] })] } },
	collection: { ...note, type: 'collection', title: 'Tools I use every day', content: 'A short list, updated now and then.', properties: { name: ['Tools I use every day'], children: [cite({ name: ['Obsidian'], url: ['https://obsidian.md/'] }), cite({ name: ['Are.na'], url: ['https://www.are.na/'] }), 'https://example.org/a-link'] } },
	issue: { ...note, type: 'issue', title: 'Footer link is broken', inReplyTo: 'https://github.com/caseyg/caseyagollan.com', content: 'The colophon link in the footer returns a 404.', properties: { name: ['Footer link is broken'], 'in-reply-to': ['https://github.com/caseyg/caseyagollan.com'] } },
	exercise: { ...note, type: 'exercise', content: 'Easy loop around the park.', properties: { exercise: [{ type: ['h-exercise'], properties: { activity: ['run'], distance: ['5.2 km'], duration: ['PT28M30S'] } }] } },
	recipe: { ...note, type: 'recipe', microformatType: 'h-recipe', title: 'Tomato toast', content: 'Toast the bread. Rub it with garlic, pile on the tomatoes, and finish with salt and oil.', properties: { name: ['Tomato toast'], ingredient: ['1 thick slice of bread', '1 ripe tomato', '1 clove garlic', 'Olive oil and flaky salt'], yield: ['1 toast'], duration: ['PT10M'] } },
	event: { ...note, type: 'event', microformatType: 'h-event', title: 'IndieWebCamp New York', content: 'A day of building our own websites together. Bring a laptop and an idea.', properties: { name: ['IndieWebCamp New York'], start: ['2026-12-16T10:00:00-05:00'], end: ['2026-12-16T17:00:00-05:00'], location: [{ type: ['h-card'], properties: { name: ['The Strand'], url: ['https://www.strandbooks.com/'], 'street-address': ['828 Broadway'], locality: ['New York'], region: ['NY'] } }] } },
	review: { ...note, type: 'review', microformatType: 'h-review', content: 'Best cortado in the neighborhood; the seats are hard.', properties: { item: [{ type: ['h-product'], properties: { name: ['Hungry Ghost'], url: ['https://example.org/hungry-ghost'] } }], rating: [4], best: [5], worst: [1] } },
	itinerary: { ...note, type: 'itinerary', content: 'Home for the holidays.', properties: { itinerary: [{ type: ['h-leg'], properties: { 'transit-type': ['air'], operator: ['JetBlue'], number: ['415'], origin: ['JFK'], destination: ['SFO'], departure: ['2026-12-20T08:00:00-05:00'], arrival: ['2026-12-20T11:30:00-08:00'] } }, { type: ['h-leg'], properties: { 'transit-type': ['train'], operator: ['Caltrain'], origin: ['San Francisco'], destination: ['Palo Alto'], departure: ['2026-12-20T13:00:00-08:00'], arrival: ['2026-12-20T13:55:00-08:00'] } }] } },
	food: { ...note, type: 'food', content: '', properties: { ate: [{ type: ['h-food'], properties: { name: ['Tomato toast'] } }] } },
	drink: { ...note, type: 'drink', content: 'Third of the day.', properties: { drank: [{ type: ['h-food'], properties: { name: ['Cortado'] } }] } },
	note: { ...note, properties: { location: [{ type: ['h-card'], properties: { name: ['Prospect Park'], locality: ['Brooklyn'], latitude: [40.6602], longitude: [-73.969] } }] } },
	audio: { ...note, type: 'audio', title: 'Voice memo', content: 'Thinking out loud about the library.', audio: [{ url: 'https://upload.wikimedia.org/wikipedia/commons/c/c8/Example.ogg', alt: 'Voice memo', type: 'audio/ogg' }], properties: { audio: ['https://upload.wikimedia.org/wikipedia/commons/c/c8/Example.ogg'] } }
};

/** A drawn stand-in for a picture of a given size: lines of text when wide, a figure when tall. */
const stand = (width: number, height: number) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#f4f4f1"/><g fill="#8a8a85">${Array.from({ length: Math.floor(height / 60) }, (_, i) => `<rect x="40" y="${40 + i * 60}" width="${(width - 80) * (i % 3 === 2 ? 0.6 : 1)}" height="20" rx="4"/>`).join('')}</g></svg>`)}`;
/** A wide picture, such as a screenshot of a paragraph, with its size known. */
export const widePicture = { url: stand(1438, 312), alt: 'A screenshot of a paragraph', width: 1438, height: 312 };
/** A tall picture with its size known. */
export const tallPicture = { url: stand(695, 909), alt: 'A tall drawing', width: 695, height: 909 };
/** A wide picture whose size nobody measured: the browser finds it out. */
export const unmeasuredPicture = { url: stand(1200, 400), alt: 'A wide picture' };

/** A post that went out as a six-post thread on both networks, as Bridgy and the direct read send it back. */
const threadText = ['', 'I wrote about collecting typefaces: https://caseyagollan.com/2026/01/10/storybook-note/', 'In a world of sameness, I’ve found myself craving ransom notes.', 'Cut-and-paste notes were, in the movies, a way to avoid the individuality of handwriting.', 'So I tried to collect a typeface from every AI lab.', 'As it turns out, an agent can’t steal fonts from an AI lab. Others refused too.', 'Ultimately, one was my willing accomplice. So I guess it makes sense.'];
const threadCopy = (network: 'bluesky' | 'mastodon', index: number): StoredMention => {
	const url = network === 'bluesky' ? `https://bsky.app/profile/caseyagollan.com/post/3t${index}` : `https://social.coop/@caseyg/90${index}`;
	return {
		id: 300 - index - (network === 'mastodon' ? 10 : 0), kind: 'reply', target: '/2026/01/10/storybook-note/', url, source: `https://brid.gy/comment/${network}/${index}`,
		author: { name: 'Casey Gollan', url: network === 'bluesky' ? 'https://bsky.app/profile/caseyagollan.com' : 'https://social.coop/@caseyg', photo: '' },
		published: '2026-01-11T09:00:00-05:00', html: `<p>${threadText[index]}</p>`
	};
};
export const syndicatedThreadLinks = [1, 2, 3, 4, 5, 6].flatMap((i) => [`https://bsky.app/profile/caseyagollan.com/post/3t${i}`]).concat([1, 2, 3, 4, 5, 6].map((i) => `https://social.coop/@caseyg/90${i}`));
/** Favorites and reposts on particular thread posts, addressed as Bridgy and the direct read write them. */
const reactionOn = (id: number, kind: 'like' | 'repost', name: string, network: 'bluesky' | 'mastodon', index: number): StoredMention => {
	const post = threadCopy(network, index).url;
	const handle = name.toLowerCase().replace(/\W/g, '');
	const fragment = network === 'bluesky' ? `#${kind === 'like' ? 'liked_by' : 'reposted_by'}_did:plc:${handle}` : `#${kind === 'like' ? 'favorited-by' : 'reblogged-by'}-${id}`;
	return { ...nativeOf(id, network, kind, name), url: `${post}${fragment}`, source: `${post}${fragment}` };
};
const threadReactions = [
	reactionOn(40, 'like', 'Grant Ink', 'bluesky', 1), reactionOn(41, 'like', 'Grant Ink', 'bluesky', 3), reactionOn(42, 'like', 'Grant Ink', 'bluesky', 4), reactionOn(43, 'like', 'Grant Ink', 'bluesky', 5),
	reactionOn(44, 'repost', 'Grant Ink', 'bluesky', 1), reactionOn(45, 'like', 'Jo Park', 'bluesky', 1), reactionOn(46, 'like', 'Lou Grant', 'mastodon', 6), reactionOn(47, 'repost', 'Pia Lund', 'mastodon', 5)
];
const threadReply = nativeReply(31, 'bluesky', 'Mo Diaz', 'The ransom note bit is great. Which lab said yes?', threadCopy('bluesky', 5));
export const syndicatedThread: StoredMention[] = [
	...[1, 2, 3, 4, 5, 6].flatMap((i) => [{ ...threadCopy('bluesky', i), network: 'bluesky' as const, thread: i }, { ...threadCopy('mastodon', i), network: 'mastodon' as const, thread: i }]),
	threadReply,
	nativeReply(32, 'bluesky', 'Casey Gollan', 'You’ll have to read to the end 🙂', threadReply),
	nativeReply(33, 'mastodon', 'Nia Shah', 'Love this one.'),
	...threadReactions
];

/** An article's versions, oldest first, as `/api/posts/history` gives them; the last is `article` itself. */
export const articleVersions: import('$lib/post-history').PostVersion[] = [
	{ id: 'a1', at: '2026-11-20T14:05:00Z', title: 'Making room', content: 'An introduction.' },
	{ id: 'a2', at: '2026-11-21T09:40:00Z', title: 'Making room for experiments', content: 'An introduction to a longer piece about creative practice.\n\n## Start small\n\nTry something small.' },
	{ id: 'a3', at: '2026-11-28T18:12:00Z', title: 'Making space for experimentation', content: 'An introduction to a longer piece about creative practice.\n\n## Start with curiosity\n\nTry something small and learn from it.' },
	{ id: 'a4', at: '2026-12-02T11:30:00Z', title: article.title, content: article.content }
];
