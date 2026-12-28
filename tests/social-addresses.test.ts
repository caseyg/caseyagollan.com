import { expect, test } from 'bun:test';
import { accountsIn, blueskyHandles, namedAddresses } from '../utils/social-addresses';

const did = 'did:plc:vg6rczizmgropmoqacijzbv6';
const post = `https://bsky.app/profile/${did}/post/3n5o4n7zd5s2b`;
const handles = new Map([[did, 'winston.cc']]);

test('a post named by its address is named by whose it is, and its link stays', () => {
	expect(namedAddresses(`<p>In reply to <a href="${post}">${post}</a></p>`, handles)).toBe(`<p>In reply to <a href="${post}">@winston.cc</a></p>`);
	expect(namedAddresses(`RE: ${post}.`, handles)).toBe('RE: @winston.cc.');
	expect(namedAddresses(`RE: ${post}`, new Map())).toBe('RE: a Bluesky post');
	expect(namedAddresses('Liked https://mas.to/@TodePond/117113125625102664', handles)).toBe('Liked @TodePond@mas.to');
});

test('other addresses and words stay as written', () => {
	const html = '<p>See https://example.com/@someone and did:plc:abc.</p>';
	expect(namedAddresses(html, handles)).toBe(html);
});

test('handles are asked for in batches, each account once, and a failed batch is left out', async () => {
	expect(accountsIn(`${post} and [x](${post})`)).toEqual([did, did]);
	const ids = Array.from({ length: 30 }, (_, i) => `did:web:${i}.example`);
	const asked: number[] = [];
	const found = await blueskyHandles([...ids, ...ids], (async (url: string) => {
		const actors = new URL(url).searchParams.getAll('actors');
		asked.push(actors.length);
		return actors.length < 25 ? new Response('', { status: 502 }) : Response.json({ profiles: actors.map((id, i) => ({ did: id, handle: i ? `h${i}` : 'handle.invalid' })) });
	}) as unknown as typeof fetch);
	expect(asked.sort()).toEqual([25, 5]);
	expect(found.size).toBe(24);
});
