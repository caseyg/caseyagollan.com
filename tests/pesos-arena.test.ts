import { describe, expect, test } from 'bun:test';
import { arenaChanges, arenaFile, planArena, type ArenaChannel, type ArenaEntry, type ArenaPost } from '../src/lib/server/publishing/pesos/arena';
import type { ArenaItem } from '../src/lib/arena';
import { readDocument, updateDocument, type Properties } from '../src/lib/server/publishing/document';
import { parsePost } from '../src/lib/server/parse-post';
import { getPostPermalink } from '../src/lib/posts-types';
import { postFacts } from '../src/lib/post-facts';
import { createPublicationManifest, publicationRevision } from '../src/lib/server/publishing/publication';
import { createPostReader } from '../src/lib/server/build-posts';

const casey = { id: 862, slug: 'casey-gollan' };
const channel = (id: number, slug: string, more: Partial<ArenaItem> = {}): ArenaItem => ({ id, type: 'Channel', slug, title: slug.replace(/-/g, ' '), state: 'available', visibility: 'public', created_at: '2018-05-06T16:41:45Z', updated_at: '2026-12-28T10:00:00Z', owner: casey, ...more });
const block = (id: number, more: Partial<ArenaEntry> = {}): ArenaEntry => ({ id, type: 'Link', title: `Block ${id}`, state: 'available', visibility: 'public', created_at: '2018-04-30T02:36:25Z', user: casey, source: { url: `https://example.com/${id}` }, ...more });
const connected = (item: ArenaEntry, position: number, at = '2018-06-01T12:00:00Z', by = 'casey-gollan'): ArenaEntry => ({ ...item, connection: { id: item.id * 10 + position, position, connected_at: at, connected_by: { slug: by } } });
const options = (posts: [string, ArenaPost][] = []) => ({ posts: new Map(posts), occupied: posts.map(([, post]) => post.path), timeZone: 'America/New_York', origin: 'https://caseyagollan.com/' });
const names = (values: unknown[] | undefined) => (values ?? []).map((value) => (value as { properties: Properties }).properties.name[0]);
const urls = (values: unknown[] | undefined) => (values ?? []).map((value) => (value as { properties: Properties }).properties.url[0]);
/** The posts a plan would leave on the site. */
async function written(plan: ReturnType<typeof planArena>): Promise<[string, ArenaPost][]> {
	return Promise.all(plan.create.map(async (post): Promise<[string, ArenaPost]> => {
		const { path, content } = await arenaFile(post);
		const [folder, name] = path.split('/');
		return [post.id, { path, properties: readDocument(content).properties, permalink: new URL(getPostPermalink(parsePost(content, folder, name)), 'https://caseyagollan.com').href }];
	}));
}

describe('Are.na as posts', () => {
	const ideas = channel(1, 'calm-ideas');
	const link = block(100);
	const theirs = block(200, { user: { slug: 'someone' }, created_at: '2015-01-01T00:00:00Z' });

	test('a block is a bookmark that names its channel, and the channel a collection that lists it', () => {
		const plan = planArena([{ channel: ideas, contents: [connected(link, 1), connected(theirs, 2, '2018-06-02T12:00:00Z')] }], [link], options());
		const [collection, own, other] = plan.create;
		expect(collection.path).toBe('collections/2018-05-06-calm-ideas.md');
		expect(collection.properties.syndication).toEqual(['https://www.are.na/casey-gollan/calm-ideas']);
		expect(names(collection.properties.children)).toEqual(['Block 200', 'Block 100']);
		// Dated in the site's time zone, so the address and the date agree.
		expect(own.path).toBe('bookmarks/2018-04-29-arena-100.md');
		expect(own.properties).toMatchObject({ 'bookmark-of': ['https://example.com/100'], syndication: ['https://www.are.na/block/100'], category: ['arena'], 'pesos-source': ['arena:block:100'] });
		expect(urls(own.properties['collected-in'])).toEqual(['https://caseyagollan.com/2018/05/06/calm-ideas/']);
		expect(urls(collection.properties.children)[1]).toBe('https://caseyagollan.com/2018/04/29/arena-100/');
		// Someone else's block dates from the connection, not from when they made it.
		expect(other.path).toBe('bookmarks/2018-06-02-arena-200.md');
	});

	test('private items and what others added are left out, wherever they are listed', () => {
		const hidden = block(300, { visibility: 'private' });
		const plan = planArena(
			[{ channel: ideas, contents: [connected(hidden, 1), connected(theirs, 2, '2018-06-02T12:00:00Z', 'someone')] }, { channel: channel(2, 'secret', { visibility: 'private' }), contents: [connected(link, 1)] }],
			[hidden, block(301, { state: 'processing' })], options());
		expect(plan.create.map((post) => post.id)).toEqual(['arena:channel:1']);
		expect(plan.create[0].properties.children).toBeUndefined();
	});

	test('a channel of a group is where a block was put, not a post', () => {
		const group = channel(3, 'group-pictures', { owner: { slug: 'a-group' } });
		const plan = planArena([{ channel: group, contents: [connected(link, 1)] }], [], options());
		expect(plan.create.map((post) => post.id)).toEqual(['arena:block:100']);
		expect(urls(plan.create[0].properties['collected-in'])).toEqual(['https://www.are.na/a-group/group-pictures']);
	});

	test('planning again changes nothing; a new connection updates both posts, a removed one too', async () => {
		const contents = [connected(link, 1)];
		const other = channel(4, 'other');
		const posts = await written(planArena([{ channel: ideas, contents }, { channel: other, contents: [] }], [link], options()));
		expect(planArena([{ channel: ideas, contents }, { channel: other, contents: [] }], [link], options(posts))).toEqual({ create: [], update: [] });
		// Only the channel that changed is read; the block keeps the other.
		const added = planArena([{ channel: other, contents: [connected(link, 1, '2026-12-28T00:00:00Z')] }], [link], options(posts));
		expect(added.create).toEqual([]);
		expect(Object.fromEntries(added.update.map(({ path, replace }) => [path.split('/')[0], names(replace['collected-in'] ?? replace.children)]))).toEqual({ bookmarks: ['calm ideas', 'other'], collections: ['Block 100'] });
		const removed = planArena([{ channel: ideas, contents: [] }], [], options(posts));
		expect(removed.update.map(({ replace }) => replace)).toEqual([{ children: [] }, { 'collected-in': [] }]);
	});

	test('items from before the import began wait for the backfill, and links to them go to Are.na', () => {
		const recent = block(400, { created_at: '2026-12-28T01:00:00Z' });
		const plan = planArena([{ channel: ideas, contents: [connected(link, 1), connected(recent, 2, '2026-12-28T01:00:00Z')] }], [recent], { ...options(), since: '2026-12-27T00:00:00Z' });
		expect(plan.create.map((post) => post.id)).toEqual(['arena:block:400']);
		expect(urls(plan.create[0].properties['collected-in'])).toEqual(['https://www.are.na/casey-gollan/calm-ideas']);
	});

	test('text keeps its Markdown quotes, and pictures are the saved copies', async () => {
		const words = block(500, { type: 'Text', title: null, source: null, content: { markdown: '&gt; Calm\n&gt; &gt; down &amp; up', plain: 'Calm' } });
		const image = block(501, { type: 'Image', title: null, source: null, image: { alt_text: 'A lamp', src: 'https://cdn.example/o.png', small: { src: 'https://cdn.example/s.png' } } });
		const plan = planArena([], [words, image], options());
		expect(plan.create[0].properties).toMatchObject({ content: ['> Calm\n> > down &amp; up'], 'bookmark-of': ['https://www.are.na/block/500'] });
		expect(plan.create[0].properties.name).toBeUndefined();
		const { content } = await arenaFile(plan.create[1], async (url) => `https://files.example/${url.split('/').pop()}`);
		expect(readDocument(content).properties).toMatchObject({ photo: [{ url: 'https://files.example/o.png', alt: 'A lamp' }], featured: ['https://files.example/s.png'] });
	});

	test('the backfill sends nothing, and a new block is a bookmark like any other', async () => {
		const [post] = planArena([], [link], options()).create;
		const read = async (archive: boolean) => { const { path, content } = await arenaFile(post, undefined, { archive }); const [folder, name] = path.split('/'); return parsePost(content, folder, name); };
		expect((await createPublicationManifest([await read(true)])).publications).toEqual([]);
		const [live] = (await createPublicationManifest([await read(false)])).publications;
		expect(live.targets).toContain('https://example.com/100');
		expect(live.syndicateTo).toEqual([]);
	});

	test('a later connection is not an edit that sends the bookmark again', async () => {
		const [post] = planArena([], [link], options()).create;
		const { path, content } = await arenaFile(post);
		const [folder, name] = path.split('/');
		const moved = updateDocument(content, { replace: { 'collected-in': [{ type: ['h-cite'], properties: { name: ['calm ideas'], url: ['https://www.are.na/casey-gollan/calm-ideas'] } }] } });
		expect(await publicationRevision(parsePost(moved, folder, name))).toBe(await publicationRevision(parsePost(content, folder, name)));
		expect(postFacts(parsePost(moved, folder, name)).map((fact) => fact.kind)).toEqual(['collected']);
	});

	test('a collection shows the small pictures of the posts in it, without changing its revision', async () => {
		const image = block(501, { image: { small: { src: 'https://cdn.example/s.png' } } });
		const plan = planArena([{ channel: ideas, contents: [connected(image, 1)] }], [], options());
		const files = await Promise.all(plan.create.map((post) => arenaFile(post, async () => 'https://files.example/s.png')));
		const posts = await createPostReader(Object.fromEntries(files.map(({ path, content }) => [`/content/${path}`, content])), false)();
		const collection = posts.find((post) => post.type === 'collection')!;
		expect(postFacts(collection)).toMatchObject([{ kind: 'collection', items: [{ photo: 'https://files.example/s.png' }] }]);
		const source = files.find(({ path }) => path.startsWith('collections/'))!;
		expect(await publicationRevision(collection)).toBe(await publicationRevision(parsePost(source.content, 'collections', source.path.split('/')[1])));
	});
});

describe('the ongoing import', () => {
	const channels = [channel(1, 'calm-ideas'), channel(2, 'quiet', { updated_at: '2020-01-01T00:00:00Z' })];
	const contents: Record<string, ArenaChannel['contents']> = { 'calm-ideas': [connected(block(100), 1)], quiet: [] };
	const answer = (asked: string[], auth: (string | undefined)[] = []) => async (url: string, headers?: Record<string, string>) => {
		asked.push(url); auth.push(headers?.Authorization);
		const inside = url.match(/channels\/([^/]+)\/contents/)?.[1];
		return { data: { data: inside ? contents[inside] : url.includes('type=Channel') ? channels : [block(100)], meta: { has_more_pages: false } } };
	};

	test('only channels that changed since they were read are read again', async () => {
		const asked: string[] = [];
		const { state, plan } = await arenaChanges(answer(asked), options(), { 2: '2020-01-01T00:00:00Z', 9: 'gone' });
		expect(asked.filter((url) => url.includes('/channels/'))).toHaveLength(1);
		expect(asked.find((url) => url.includes('/channels/'))).toContain('user_id=862');
		expect(state).toEqual({ 1: '2026-12-28T10:00:00Z', 2: '2020-01-01T00:00:00Z' });
		expect(plan.create.map((post) => post.id)).toEqual(['arena:channel:1', 'arena:block:100']);
	});

	test('a connected account’s token is sent, and none without one', async () => {
		const auth: (string | undefined)[] = [];
		await arenaChanges(answer([], auth), options(), {}, 'secret');
		expect(new Set(auth)).toEqual(new Set(['Bearer secret']));
		const guest: (string | undefined)[] = [];
		await arenaChanges(answer([], guest), options());
		expect(new Set(guest)).toEqual(new Set([undefined]));
	});
});
