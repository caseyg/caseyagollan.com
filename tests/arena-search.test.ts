import { expect, test } from 'bun:test';
import { arenaDocument, type ArenaItem } from '../src/lib/arena';
import { parsePost } from '../src/lib/server/parse-post';
import { arenaImport, arenaPostDocument } from '../utils/arena-search';
import { agentSearchDocument, searchDocuments } from '../src/lib/server/site-tools/site-search';

const post = parsePost(`---
bookmarkOf: https://example.com/lamp
title: A calm lamp
date: 2018-01-13T15:08:36-05:00
collected-in:
  - type: [h-cite]
    properties: { name: [Quiet things], url: ["https://caseyagollan.com/2018/01/01/quiet-things/"] }
syndication: ["https://www.are.na/block/7"]
category: [arena]
pesos-source: ["arena:block:7"]
featured: ["https://files.example/s.webp"]
---
Glows.`, 'bookmarks', '2018-01-13-arena-7.md');
const item: ArenaItem = { id: 7, type: 'Link', title: 'A calm lamp', created_at: '2018-01-13T20:08:36Z' };

test('an imported item is one Are.na result at the site’s page, found by its channel too', () => {
	const document = arenaPostDocument(post, arenaImport(post)!, arenaDocument(item));
	expect(document).toMatchObject({ url: '/2018/01/13/arena-7/', source: 'https://www.are.na/block/7', kind: 'link', image: 'https://files.example/s.webp', tags: 'arena' });
	const index = [agentSearchDocument(document.url, document.title, 'arena', { date: document.date, kind: document.kind, source: document.source, tags: document.tags }, document.html)];
	expect(searchDocuments(index, 'quiet things', { type: 'arena' })).toMatchObject([{ url: '/2018/01/13/arena-7/', source: 'https://www.are.na/block/7', kind: 'link' }]);
});

test('the address Are.na lists an item under is the one its post names, so neither is indexed twice', () => {
	expect(arenaDocument(item).url).toBe(arenaImport(post)!);
	expect(arenaImport({ ...post, properties: { 'pesos-source': ['at://did/app.bsky.feed.post/1'] } })).toBeUndefined();
});
