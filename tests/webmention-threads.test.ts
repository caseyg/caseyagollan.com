import { describe, expect, test } from 'bun:test';
import { byPerson, combineResponses, countMentions, groupMentions, markThread, reactedPost, threadPositions, threadShape, type StoredMention } from '../src/lib/webmentions';

const bsky = (rkey: string) => `https://bsky.app/profile/caseyagollan.com/post/${rkey}`;
const toot = (id: number) => `https://social.coop/@caseyg/${id}`;
const syndication = [bsky('a1'), bsky('a2'), bsky('a3'), bsky('a4'), toot(1), toot(2), toot(3), toot(4)];

let next = 100;
const casey = { name: 'Casey Gollan', url: 'https://bsky.app/profile/caseyagollan.com', photo: '' };
/** A copy Bridgy sends back: no network, no parent, and all sent at once (ids in reverse). */
const bridgy = (url: string, text: string): StoredMention => ({
	id: next--, kind: 'reply', target: '/2026/12/06/a/', url, source: 'https://brid.gy/comment/x', author: casey, text, published: '2026-12-07T04:42:54Z'
});
const reply = (url: string, name: string, parent?: string, published = '2026-12-07T06:00:00Z'): StoredMention => ({
	id: next++ + 1000, kind: 'reply', target: '/2026/12/06/a/', url, source: url, author: { name, url: `https://x.example/${name}`, photo: '' }, network: 'bluesky', text: 'hi', published, ...(parent ? { parent } : {})
});

describe('syndicated threads', () => {
	test('numbers each network’s copies in order', () => {
		const positions = threadPositions(syndication);
		expect(positions.get('bsky:a3')).toEqual({ network: 'bluesky', index: 3, total: 4 });
		expect(positions.get('social.coop/@caseyg/2')).toEqual({ network: 'mastodon', index: 2, total: 4 });
	});

	test('Casey’s own later posts are the thread, in order, and not counted as replies', () => {
		const mentions = [bridgy(bsky('a4'), 'four'), bridgy(bsky('a3'), 'three'), bridgy(bsky('a2'), 'two'), bridgy(toot(4), 'four'), bridgy(toot(2), 'two'), reply('https://bsky.app/profile/ann.example/post/r1', 'ann', bsky('a3')), reply('https://bsky.app/profile/bo.example/post/r2', 'bo')];
		const marked = markThread(mentions, syndication);
		expect(countMentions(marked).reply).toBe(2);
		const groups = groupMentions(marked);
		const shape = threadShape(groups.thread, groups.replies, syndication);
		// Same length on both networks: one thread, each post with both of its copies.
		expect(shape.threads.length).toBe(1);
		const posts = shape.threads[0].posts;
		expect(posts.map((post) => [post.index, post.total, post.copies.map((copy) => copy.network)])).toEqual([
			[2, 4, ['bluesky', 'mastodon']],
			[3, 4, ['bluesky']],
			[4, 4, ['bluesky', 'mastodon']]
		]);
		expect(posts[1].replies.map((node) => node.reply.author.name)).toEqual(['ann']);
		expect(shape.replies.map((node) => node.reply.author.name)).toEqual(['bo']);
	});

	test('threads split differently on each network show apart', () => {
		const uneven = [bsky('a1'), bsky('a2'), bsky('a3'), toot(1), toot(2)];
		const marked = markThread([bridgy(bsky('a2'), 'two'), bridgy(toot(2), 'two')], uneven);
		const shape = threadShape(groupMentions(marked).thread, [], uneven);
		expect(shape.threads.map((thread) => [thread.network, thread.total, thread.posts.length])).toEqual([['bluesky', 3, 1], ['mastodon', 2, 1]]);
	});

	test('a post that went out as one post has no thread', () => {
		const mentions = [reply(bsky('zz'), 'casey self-reply')];
		expect(markThread(mentions, [bsky('a1'), toot(1)])).toBe(mentions);
	});
});

describe('likes on a thread', () => {
	const like = (id: number, post: string, who: string, network?: 'bluesky'): StoredMention => ({
		id, kind: 'like', target: '/2026/12/06/a/', url: `${post}#liked_by_did:plc:${who}`, source: network ? post : 'https://brid.gy/like/x', author: { name: who, url: `https://bsky.app/profile/${who}.example`, photo: '' }, ...(network ? { network } : {})
	});
	test('each like keeps its post and counts, shown once per person', () => {
		const likes = [like(1, bsky('a1'), 'grant'), like(2, bsky('a3'), 'grant'), like(3, bsky('a4'), 'grant'), like(4, bsky('a1'), 'gabe')];
		expect(reactedPost(likes[1])).toBe('bsky:a3');
		expect(byPerson(likes).map((person) => [person.mention.author.name, person.all.length])).toEqual([['grant', 3], ['gabe', 1]]);
		expect(countMentions(likes).like).toBe(4);
	});
	test('a Bridgy like and the same like read directly are one, but likes on two posts stay two', () => {
		const combined = combineResponses([like(1, bsky('a3'), 'grant'), like(2, bsky('a4'), 'grant')], [like(3, bsky('a3'), 'grant', 'bluesky')]);
		expect(combined.map((mention) => [mention.id, reactedPost(mention)])).toEqual([[2, 'bsky:a4'], [1, 'bsky:a3']]);
	});
});
