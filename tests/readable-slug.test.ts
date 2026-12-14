import { describe, expect, test } from 'bun:test';
import { readableSlug } from '../src/lib/post-slug';
import { setup } from './helpers/micropub';

describe('readable slugs for new posts', () => {
  test('come from the title, cut at a whole word', () => {
    expect(readableSlug('My Trip, Day 2', 'ignored')).toBe('my-trip-day-2');
    expect(readableSlug("Casey’s notes on <ai>Claude</ai>")).toBe('caseys-notes-on-claude');
    const long = readableSlug('A title that goes on and on well past the length any address should ever need to be');
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith('-')).toBe(false);
    expect('A title that goes on and on well past the length any address should ever need to be'.toLowerCase().replaceAll(' ', '-').startsWith(long)).toBe(true);
  });

  test('take the first few words of the text when there is no title', () => {
    expect(readableSlug('', 'Had the **best** coffee at [Cafe Grumpy](https://cafegrumpy.com) this morning')).toBe('had-the-best-coffee-at');
    expect(readableSlug(undefined, '<p>Hello <strong>moon</strong></p>')).toBe('hello-moon');
    expect(readableSlug(undefined, 'https://example.com/a ![a picture](https://example.com/p.jpg) Look')).toBe('look');
    expect(readableSlug(undefined, '')).toBe('');
  });

  test('Micropub posts without mp-slug get one, with -2 for the same words on the same day', async () => {
    const app = setup();
    const first = await app.send({ properties: { content: ['Hello there, little moon of mine tonight'] } });
    expect(first.headers.get('Location')).toBe('https://example.com/2026/11/06/hello-there-little-moon-of/');
    const second = await app.send({ properties: { content: ['Hello there little moon of the sea'] } });
    expect(second.headers.get('Location')).toBe('https://example.com/2026/11/06/hello-there-little-moon-of-2/');
    const titled = await app.send({ properties: { name: ['An Article'], content: ['Body'] } });
    expect(titled.headers.get('Location')).toBe('https://example.com/2026/11/06/an-article/');
    const checkin = await app.send({ properties: { checkin: [{ type: ['h-card'], properties: { name: ['Prospect Park'] } }] } });
    expect(checkin.headers.get('Location')).toBe('https://example.com/2026/11/06/prospect-park/');
    const photo = await app.send({ properties: { photo: ['https://example.com/media/a.png'] } });
    expect(photo.headers.get('Location')).toMatch(/^https:\/\/example\.com\/2026\/11\/06\/[\w-]+\/$/);
  });
});
