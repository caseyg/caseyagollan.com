import { expect, test } from 'bun:test';
import { wikiPages, wikiDocuments, loadWikiDocuments } from '../utils/wiki-search';

test('only sitemap-listed Markdown pages use canonical URLs and metadata', () => {
 const pages = wikiPages({
  'Art Under Risk.md': { frontmatter: { permalink: 'art-under-risk', tags: ['art'], year: 2024, aliases: ['AUR'] } },
  'Now.md': {},
  'Secret.md': { frontmatter: { publish: false } },
  'Unlisted.md': {},
  'image.png': null
 }, '<urlset><loc>https://cag.wiki/art-under-risk</loc><loc>https://cag.wiki/Now</loc><loc>https://cag.wiki/Secret</loc></urlset>');
 expect(pages.map(page => page.url)).toEqual(['https://cag.wiki/art-under-risk', 'https://cag.wiki/Now']);
 expect(pages[0]).toMatchObject({title: 'Art Under Risk', tags: ['art'], year: ['2024'], aliases: ['AUR']});
});

test('search documents use the wiki browser address, keep the cag.wiki one, and drop hidden text', () => {
 const [page] = wikiDocuments({ fetchedAt: '', attachments: [], pages: [{ path: 'Art Under Risk.md', url: 'https://cag.wiki/art-under-risk', title: 'Art Under Risk', tags: [], aliases: ['AUR'], year: [], markdown: '---\npublish: true\npermalink: hidden-slug\n---\nGovernance [[Topic|Visible label]] ![[image.png]] %%private comment%%' }] });
 expect(page).toMatchObject({ url: '/wiki/art-under-risk', source: 'https://cag.wiki/art-under-risk' });
 expect(page.html).toContain('Governance');
 expect(page.html).toContain('Visible label');
 expect(page.html).toContain('AUR');
 for (const text of ['hidden-slug', 'publish:', 'image.png', 'private comment', '[[']) expect(page.html).not.toContain(text);
});

test('failed remote reads fail indexing', async () => {
 const fetcher = (async () => new Response('Unavailable', {status: 503}));
 await expect(loadWikiDocuments(fetcher, {retryDelayMs: 0})).rejects.toThrow('Wiki: 503');
});

test('sitemap URLs that encode spaces as + still match their pages', () => {
 const pages = wikiPages({'Dog Names Overheard.md': null, 'Notes/A & B.md': {}}, '<urlset><loc>https://cag.wiki/Dog+Names+Overheard</loc><loc>https://cag.wiki/Notes/A%20&amp;%20B</loc></urlset>');
 expect(pages.map(page => [page.title, page.url])).toEqual([['Dog Names Overheard', 'https://cag.wiki/Dog+Names+Overheard'], ['A & B', 'https://cag.wiki/Notes/A%20&%20B']]);
});

test('transient fetch failures are retried', async () => {
 let calls = 0;
 const fetcher = async (url: string) => {
  if (url.includes('sitemap') && calls++ === 0) throw new DOMException('The operation timed out.', 'TimeoutError');
  if (url.includes('sitemap')) return new Response('<urlset><loc>https://cag.wiki/Now</loc></urlset>');
  if (url.includes('/cache/')) return new Response(JSON.stringify({'Now.md': {}}));
  return new Response('Now page');
 };
 const documents = await loadWikiDocuments(fetcher, {retryDelayMs: 0});
 expect(calls).toBe(2);
 expect(documents.map(page => [page.url, page.source])).toEqual([['/wiki/now', 'https://cag.wiki/Now']]);
});

test('client errors are not retried', async () => {
 let calls = 0;
 const fetcher = async () => { calls++; return new Response('Missing', {status: 404}); };
 await expect(loadWikiDocuments(fetcher, {retryDelayMs: 0})).rejects.toThrow('Wiki: 404');
 // The page list, the sitemap and the site options are each asked for once.
 expect(calls).toBe(3);
});

test('an empty sitemap falls back to every page the vault publishes', () => {
 const pages = wikiPages({'Dog Names Overheard.md': null, 'Now.md': {frontmatter: {permalink: 'now'}}, 'Secret.md': {frontmatter: {publish: false}}, 'image.png': null}, '<?xml version="1.0"?><urlset></urlset>');
 expect(pages.map(page => page.url)).toEqual(['https://cag.wiki/Dog+Names+Overheard', 'https://cag.wiki/now']);
});
