import { describe, expect, test } from 'bun:test';
import { applyHillAction, clampX, MESS_H, MESS_W, mergeDrafts, messPoint, messStage, messTrack, nearestPlace, parseHillAction, parseItems, pileDots, publicDots, stepOrder, type HillItem } from '../src/lib/draft-hill';
import { composerHillDraft, contentHillDraft, dropHillDraft, readHill, refreshHill } from '../src/lib/server/draft-hill';
import { GET, POST } from '../src/routes/api/drafts/hill/+server';

const item = (key: string, x = 0, hidden = false): HillItem => ({ key, title: `Title ${key}`, href: `/new/note/?draft=${key.slice(2)}`, x, hidden });

function bucket(initial?: unknown) {
	const files = new Map<string, string>(initial ? [['private/drafts/hill.json', JSON.stringify(initial)]] : []);
	return { files, get: async (key: string) => (files.has(key) ? { json: async () => JSON.parse(files.get(key)!) } : null), put: async (key: string, body: string) => void files.set(key, body) } as unknown as R2Bucket & { files: Map<string, string> };
}
const event = (request: Request, env: Record<string, unknown>) => ({ request, url: new URL(request.url), platform: { env } }) as never;

describe('draft hill', () => {
	test('the scribble runs left to right inside its box, with a point for every tenth of a place', () => {
		const track = messTrack();
		expect(track).toHaveLength(1001);
		expect(track.every(([x, y]) => x >= 0 && x <= MESS_W && y >= 0 && y <= MESS_H)).toBe(true);
		expect(messPoint(0).x).toBeLessThan(MESS_W * 0.05);
		expect(messPoint(100).x).toBeGreaterThan(MESS_W * 0.95);
		// Stored places from before still land on the line: the ends stay the ends.
		expect(messPoint(140)).toEqual(messPoint(100));
		expect([messStage(0), messStage(50), messStage(100)]).toEqual([0, 1, 2]);
		expect(clampX(140)).toBe(100);
		expect(clampX(Number.NaN)).toBe(0);
	});

	test('the tangle doubles back: somewhere later on the line sits left of somewhere earlier', () => {
		const track = messTrack();
		expect(track.some(([x], index) => index > 0 && x < track[index - 1][0])).toBe(true);
	});

	test('a pointer on the line picks that place; where strands cross it keeps to the one the dot is on', () => {
		for (const place of [0, 12.5, 37, 50, 64.2, 88, 100]) {
			const { x, y } = messPoint(place);
			expect(Math.abs(nearestPlace(x, y, place) - place)).toBeLessThanOrEqual(0.2);
		}
		// Small steps along the line from any place follow it, rather than jumping strands.
		let place = 0;
		for (let step = 1; step <= 1000; step++) {
			const { x, y } = messPoint(step / 10);
			place = nearestPlace(x, y, place);
		}
		expect(place).toBeGreaterThan(99.5);
	});

	test('a new draft starts hidden at the foot, first; known ones keep their place and take new titles', () => {
		const merged = mergeDrafts([item('c:a', 40), item('c:b', 80, true)], [{ key: 'c:b', title: 'Renamed', href: '/new/article/?draft=b' }, { key: 'p:/2026/11/28/x/', title: 'New', href: '/2026/11/28/x/edit/' }]);
		expect(merged.map((one) => [one.key, one.x, one.hidden, one.title])).toEqual([['p:/2026/11/28/x/', 0, true, 'New'], ['c:b', 80, true, 'Renamed']]);
	});

	test('an incomplete listing drops nothing', () => {
		expect(mergeDrafts([item('c:a', 40)], [], false).map((one) => one.key)).toEqual(['c:a']);
		expect(mergeDrafts([item('c:a', 40)], [], true)).toEqual([]);
	});

	test('move, hide, show and order', () => {
		let items = [item('c:a'), item('c:b'), item('c:c')];
		items = applyHillAction(items, { action: 'move', key: 'c:b', x: 63.26 });
		items = applyHillAction(items, { action: 'hide', key: 'c:a' });
		items = applyHillAction(items, { action: 'order', keys: ['c:c', 'c:gone', 'c:a'] });
		expect(items.map((one) => [one.key, one.x, one.hidden])).toEqual([['c:c', 0, false], ['c:a', 0, true], ['c:b', 63.3, false]]);
		expect(applyHillAction(items, { action: 'show', key: 'c:a' })[1].hidden).toBe(false);
		expect(stepOrder(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
		expect(stepOrder(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c']);
	});

	test('submitted changes are checked', () => {
		expect(parseHillAction({ action: 'move', key: 'c:a', x: 400 })).toEqual({ action: 'move', key: 'c:a', x: 100 });
		expect(parseHillAction({ action: 'move', key: 'c:a', x: '4' })).toBeNull();
		expect(parseHillAction({ action: 'hide', key: 'nope' })).toBeNull();
		expect(parseHillAction({ action: 'order', keys: ['c:a', 7] })).toBeNull();
		expect(parseHillAction({ action: 'delete', key: 'c:a' })).toBeNull();
	});

	test('stored items are cleaned: bad keys, repeats, and links off the site', () => {
		const items = parseItems([{ key: 'c:a', title: ' A  title ', href: 'https://evil.example/', x: 20 }, { key: 'c:a', title: 'again', href: '/x', x: 1 }, { key: 'x', title: 'bad' }, { key: 'p:/2026/1/2/s/', title: 'T'.repeat(200), href: '//evil.example', x: -5, hidden: true }]);
		expect(items).toHaveLength(2);
		expect(items[0]).toEqual({ key: 'c:a', title: 'A title', href: '/new/', x: 20, hidden: false });
		expect(items[1].href).toBe('/new/');
		expect(items[1].title).toHaveLength(80);
		expect(items[1].x).toBe(0);
	});

	test('dots at one place stack', () => {
		expect(pileDots([0, 0, 1, 50, 0], 768).map((spot) => spot.level)).toEqual([0, 1, 2, 0, 3]);
	});

	test('a pile too tall for the chart goes on in columns, inside it and with no dot on another', () => {
		for (const width of [240, 320, 768]) {
			for (const place of [0, 40, 100]) {
				const xs = Array(24).fill(place);
				const at = messPoint(place);
				const drawn = pileDots(xs, width).map(({ level, column, crowded }) => {
					expect(crowded).toBe(true);
					return { x: (at.x / MESS_W) * width + (at.x > MESS_W * 0.55 ? -1 : 1) * column * 17, y: (at.y / MESS_W) * width - level * 17 };
				});
				for (const [i, { x, y }] of drawn.entries()) {
					expect(y).toBeGreaterThanOrEqual(7 - 28);
					expect(x).toBeGreaterThanOrEqual(0);
					expect(x).toBeLessThanOrEqual(width);
					for (const other of drawn.slice(0, i)) expect(Math.hypot(other.x - x, other.y - y)).toBeGreaterThanOrEqual(14);
				}
			}
		}
	});

	test('visitors get places and titles only, and nothing of hidden drafts', () => {
		const dots = publicDots([item('c:secret', 10, true), item('c:a', 30)]);
		expect(dots).toEqual([{ x: 30, title: 'Title c:a' }]);
	});

	test('draft addresses', () => {
		expect(composerHillDraft({ id: '20261128-ab', kind: 'article', title: 'T', updated: '' })).toEqual({ key: 'c:20261128-ab', title: 'T', href: '/new/article/?draft=20261128-ab' });
		expect(contentHillDraft({ path: '/2026/11/25/changelog/', folder: 'articles', file: 'articles/2026-11-25-changelog.md', title: 'C', date: '', pull: { number: 21, title: 'x' } })).toEqual({ key: 'p:/2026/11/25/changelog/', title: 'C', href: '/2026/11/25/changelog/edit/?pr=21' });
	});

	test('a deleted draft leaves the hill at once, and the rest keep their places', async () => {
		const state = bucket({ items: [item('c:a', 40), item('p:/2026/1/2/s/', 70)], listed: 5 });
		await dropHillDraft(state, 'c:a');
		expect(await readHill(state)).toEqual({ items: [item('p:/2026/1/2/s/', 70)], listed: 5 });
		// One that isn't there, or no bucket at all, changes nothing and never throws.
		await dropHillDraft(state, 'c:missing');
		await dropHillDraft(undefined, 'c:a');
		expect((await readHill(state)).items).toHaveLength(1);
	});

	test('a failed source keeps what was known and is listed again next time', async () => {
		const before = { items: [item('c:a', 40), item('p:/2026/1/2/s/', 70)], listed: 5 };
		const failed = await refreshHill(before, { composer: async () => { throw new Error('down'); }, content: async () => ({ drafts: [] }) }, 99);
		expect(failed.error).toBeTruthy();
		expect(failed.file.items.map((one) => one.key)).toEqual(['c:a', 'p:/2026/1/2/s/']);
		expect(failed.file.listed).toBe(5);
		const ok = await refreshHill(before, { composer: async () => [], content: async () => ({ drafts: [] }) }, 99);
		expect(ok.file).toEqual({ items: [], listed: 99 });
	});
});

describe('/api/drafts/hill', () => {
	const stored = { items: [item('c:secret', 10, true), item('c:a', 30)], listed: 1 };

	test('a visitor is sent only dots, and the answer names no draft id or address', async () => {
		const response = await GET(event(new Request('https://caseyagollan.com/api/drafts/hill'), { PUBLISHING_STATE: bucket(stored) }));
		const text = await response.text();
		expect(JSON.parse(text)).toEqual({ dots: [{ x: 30, title: 'Title c:a' }] });
		expect(text).not.toContain('secret');
		expect(text).not.toContain('/new/');
		expect(response.headers.get('cache-control')).toContain('public');
	});

	test('asking as the owner without a session changes nothing about the answer', async () => {
		const response = await GET(event(new Request('https://caseyagollan.com/api/drafts/hill?owner&fresh=1', { headers: { cookie: '__Host-indieauth-session=forged' } }), { PUBLISHING_STATE: bucket(stored) }));
		expect(Object.keys(await response.json())).toEqual(['dots']);
	});

	test('a change without the owner session is refused and nothing is written', async () => {
		const state = bucket(stored);
		const response = await POST(event(new Request('https://caseyagollan.com/api/drafts/hill', { method: 'POST', headers: { origin: 'https://caseyagollan.com', 'content-type': 'application/json', 'x-csrf-token': 'x' }, body: JSON.stringify({ action: 'show', key: 'c:secret' }) }), { PUBLISHING_STATE: state }));
		expect(response.status).toBe(401);
		expect(JSON.parse(state.files.get('private/drafts/hill.json')!)).toEqual(stored);
	});
});
