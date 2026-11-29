import { describe, expect, test } from 'bun:test';
import { canRender, namesPdf, PDF_PAGES_ALL, pageRange, pdfName, pdfPageBlock, pdfPages, renderAsk, renderBlock, renderSize, screenshotBlock, screenshotWidth, sizedPicture, isFullScreenshot, SCREENSHOT_FULL, TOUCH_PIXELS, type RenderAnswer, type PdfReader, type PdfStore, type RenderedPage } from '../src/lib/table-render';
import { keepPdfPage, keptPdfPage, pageNumber, renderAddress, renderKind, renderTarget } from '../src/lib/server/table-render';
import { copyWidth, fullScreenshotCopy, jpegSize, type ScreenshotEnvironment } from '../src/lib/server/screenshot';
import { tableOpTimeout } from '../src/lib/server/chat/canvas';
import type { TableOp } from '../src/lib/table-agent';

const jpeg = (width: number, height: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc2, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]);

describe('rendering onto a table', () => {
	test('page ranges: one page, a span, an open end, and never more than twelve at once', () => {
		expect(pageRange(undefined)).toEqual({ from: 1, count: 12 });
		expect(pageRange('3')).toEqual({ from: 3, count: 1 });
		expect(pageRange(7)).toEqual({ from: 7, count: 1 });
		expect(pageRange('13-24')).toEqual({ from: 13, count: 12 });
		expect(pageRange('pages 2 to 4')).toEqual({ from: 2, count: 3 });
		expect(pageRange('5-')).toEqual({ from: 5, count: 12 });
		expect(pageRange('1-400')).toEqual({ from: 1, count: 12 });
		expect(pageRange('all of them')).toEqual({ from: 1, count: 12 });
	});

	test('a rendered picture’s block is exactly as tall as its picture', () => {
		expect(renderSize({ w: 1236, h: 1600 })).toEqual({ w: 320, h: 414 });
		// A landscape slide is set down wider.
		expect(renderSize({ w: 1600, h: 900 })).toEqual({ w: 480, h: 270 });
		expect(renderSize({ w: 1280, h: 5400 }, 480)).toEqual({ w: 480, h: 2025 });
		// An endless page is capped.
		expect(renderSize({ w: 1280, h: 90000 }, 480).h).toBe(8000);
	});

	test('blocks: a page opens the PDF at that page; a screenshot opens its page', () => {
		const page: RenderedPage = { page: 3, src: '/api/tables/render?pdf=x&page=3', w: 1236, h: 1600, pages: 15 };
		expect(pdfPageBlock('https://example.com/a.pdf#page=9', 'A paper', page)).toEqual({ kind: 'image', url: 'https://example.com/a.pdf#page=3', title: 'A paper, page 3', meta: 'Page 3 of 15', image: page.src });
		expect(screenshotBlock('https://www.indieweb.org/Micropub', '')).toMatchObject({ kind: 'image', title: 'Screenshot of indieweb.org', meta: 'Whole page · indieweb.org', image: '/api/screenshot?url=https%3A%2F%2Fwww.indieweb.org%2FMicropub&full=1' });
		expect(pdfName('https://example.com/files/calm_tech-notes.pdf?x=1')).toBe('calm tech notes');
	});

	const reader = (pages: number, opened: string[], drew: number[]): PdfReader => ({
		open: async (address) => { opened.push(address); return { pages, draw: async (page) => { drew.push(page); return { picture: new Blob([jpeg(1236, 1600)]), w: 1236, h: 1600 }; }, close() {} }; }
	});
	const memory = (): PdfStore & { held: Map<number, RenderedPage> } => {
		const held = new Map<number, RenderedPage>();
		return { held, kept: async (page) => held.get(page) ?? null, keep: async (page, _picture, size) => { held.set(page, { page, src: `kept/${page}`, ...size }); return `kept/${page}`; } };
	};

	test('pages are drawn once: kept ones are reused, and the PDF isn’t opened when all are kept', async () => {
		const store = memory(), opened: string[] = [], drew: number[] = [];
		const first = await pdfPages('https://example.com/a.pdf', { from: 1, count: 12 }, store, reader(5, opened, drew));
		expect(first).toMatchObject({ total: 5, drawn: 5 });
		expect(first.pages.map((page) => page.page)).toEqual([1, 2, 3, 4, 5]);
		const again = await pdfPages('https://example.com/a.pdf', { from: 1, count: 12 }, store, reader(5, opened, drew));
		expect(again).toMatchObject({ total: 5, drawn: 0 });
		expect(opened).toHaveLength(1);
		// One page missing: only that one is drawn.
		store.held.delete(4);
		drew.length = 0;
		expect((await pdfPages('https://example.com/a.pdf', { from: 3, count: 3 }, store, reader(5, opened, drew))).drawn).toBe(1);
		expect(drew).toEqual([4]);
		// Past the end: nothing, but the length is known.
		expect(await pdfPages('https://example.com/a.pdf', { from: 9, count: 12 }, memory(), reader(5, opened, drew))).toEqual({ pages: [], total: 5, drawn: 0 });
	});

	test('only public https addresses, and only real page numbers', () => {
		expect(renderAddress('https://arxiv.org/pdf/1706.03762')).toBe('https://arxiv.org/pdf/1706.03762');
		for (const address of ['http://arxiv.org/a.pdf', 'https://localhost/a.pdf', 'https://127.0.0.1/a.pdf', 'https://printer.local/a.pdf', 'https://user:pw@example.com/a.pdf', 'https://example.com:8443/a.pdf', 'file:///etc/passwd', '/a.pdf', 7]) expect(renderAddress(address)).toBeNull();
		expect(pageNumber('3')).toBe(3);
		for (const page of ['0', '-1', '2.5', 'x', '99999']) expect(pageNumber(page)).toBeNull();
	});

	test('a kept page is a JPEG with its size; anything else is refused', async () => {
		const objects = new Map<string, { size: number; customMetadata?: Record<string, string> }>();
		const bucket = { head: async (key: string) => objects.get(key) ?? null, put: async (key: string, body: ArrayBuffer, options: { customMetadata?: Record<string, string> }) => { objects.set(key, { size: body.byteLength, customMetadata: options.customMetadata }); } } as unknown as R2Bucket;
		const address = 'https://example.com/a.pdf';
		expect(await keptPdfPage(bucket, address, 2)).toBeNull();
		const kept = await keepPdfPage(bucket, address, 2, jpeg(1236, 1600).buffer as ArrayBuffer, { w: 1236, h: 1600, pages: 15 });
		expect(kept).toEqual({ page: 2, src: '/api/tables/render?pdf=https%3A%2F%2Fexample.com%2Fa.pdf&page=2', w: 1236, h: 1600, pages: 15 });
		expect(await keptPdfPage(bucket, address, 2)).toEqual(kept);
		expect([...objects.keys()][0]).toMatch(/^renders\/pdf\/[0-9a-f]{32}\/2\.jpg$/);
		expect(keepPdfPage(bucket, address, 3, new TextEncoder().encode('<html>').buffer as ArrayBuffer, { w: 1, h: 1, pages: 15 })).rejects.toThrow('must be a JPEG');
		expect(keepPdfPage(bucket, address, 3, new Uint8Array(2_000_001).buffer, { w: 1, h: 1, pages: 15 })).rejects.toThrow('too large');
	});

	test('an address is a PDF by its name, or by what it sends', async () => {
		const dns = Response.json({ Status: 0, Answer: [{ type: 1, data: '93.184.216.34' }] });
		const sends = (type: string) => (async (input: RequestInfo | URL) => String(input).startsWith('https://cloudflare-dns.com/') ? dns.clone() : new Response('x', { headers: { 'content-type': type, 'content-length': '1' } })) as typeof fetch;
		const never = (async () => { throw new Error('not asked'); }) as unknown as typeof fetch;
		expect(await renderKind('https://example.com/files/Paper.PDF?download=1', never)).toBe('pdf');
		expect(await renderKind('https://arxiv.org/pdf/1706.03762', sends('application/pdf'))).toBe('pdf');
		expect(await renderKind('https://indieweb.org/Micropub', sends('text/html; charset=utf-8'))).toBe('page');
		// Unreachable or unclear: a page, which the screenshot then reports on.
		expect(await renderKind('https://example.com/thing', never)).toBe('page');
	});

	test('a JPEG’s size is read from its frame header', () => {
		expect(jpegSize(jpeg(1280, 5400))).toEqual({ width: 1280, height: 5400 });
		expect(jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
		expect(jpegSize(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull();
	});

	test('drawing a PDF’s pages gets longer to answer than other changes', () => {
		expect(tableOpTimeout('add_pdf_pages', false)).toBe(90_000);
		expect(tableOpTimeout('arrange', false)).toBe(30_000);
		expect(tableOpTimeout('add_pdf_pages', true)).toBe(12_000);
	});

	test('Screenshot is offered for a block with a page, not for a picture or a quote taken from one', () => {
		expect(canRender({ kind: 'link', url: 'https://indieweb.org/Micropub' })).toBe(true);
		expect(canRender({ kind: 'post', url: '/2026/a-post/' })).toBe(true);
		expect(canRender({ kind: 'image', url: 'https://indieweb.org/Micropub' })).toBe(false);
		expect(canRender({ kind: 'quote', url: '/wiki/calm#:~:text=x' })).toBe(false);
		expect(canRender({ kind: 'link', url: 'http://example.com/' })).toBe(false);
		expect(canRender(undefined)).toBe(false);
	});

	const link = { id: 'b1', x: 100, y: 200, w: 240, h: 120, url: 'https://indieweb.org/Micropub', title: 'Micropub' };
	const table = (ran: TableOp[]) => async (op: TableOp) => { ran.push(op); return op.op === 'add_blocks' ? { added: ['s1'] } : op.op === 'frame' ? { added: [{ id: 'f1' }] } : {}; };

	test('the Screenshot button sets the whole page beside its block and joins them', async () => {
		const ran: TableOp[] = [], asked: string[] = [];
		const ask = async (address: string, title: string): Promise<RenderAnswer> => { asked.push(renderAsk(address, title)); return { kind: 'page', address, title, src: '/api/screenshot?url=x&full=1', w: 1280, h: 5400 }; };
		expect(await renderBlock(table(ran), link, ask, async () => ({}))).toEqual({ ids: ['s1'], left: 0 });
		expect(asked).toEqual(['/api/tables/render?shot=https%3A%2F%2Findieweb.org%2FMicropub&title=Micropub']);
		expect(ran.map((op) => op.op)).toEqual(['add_blocks', 'tidy', 'connect']);
		expect(ran[0]).toMatchObject({ blocks: [{ kind: 'image', url: link.url, title: 'Screenshot of Micropub', image: '/api/screenshot?url=x&full=1' }], sizes: [{ w: 480, h: 2025 }], plain: true, at: { x: 440, y: 200 } });
		expect(ran[2]).toEqual({ op: 'connect', links: [{ from: 'b1', to: 's1' }] });
	});

	test('the Screenshot button on a PDF sets its pages in a frame, and passes on what the site says', async () => {
		const ran: TableOp[] = [], drew: Extract<TableOp, { op: 'add_pdf_pages' }>[] = [];
		const ask = async (address: string): Promise<RenderAnswer> => ({ kind: 'pdf', address, title: '' });
		const pdf = { ...link, url: 'https://example.com/calm_tech.pdf', title: 'https://example.com/calm_tech.pdf' };
		// A PDF of `total` pages, drawn as asked.
		const draws = (total: number) => async (op: Extract<TableOp, { op: 'add_pdf_pages' }>) => { drew.push(op); return { pages: total, added: Array.from({ length: Math.min(op.count ?? 12, total - (op.from ?? 1) + 1) }, (_, index) => ({ id: `p${(op.from ?? 1) + index}`, page: (op.from ?? 1) + index })) }; };
		// The first page alone: no frame, the arrow goes to the page.
		expect(await renderBlock(table(ran), pdf, ask, draws(30), 'first')).toEqual({ ids: ['p1'], left: 0 });
		expect(drew).toEqual([{ op: 'add_pdf_pages', url: pdf.url, title: 'calm tech', block: 'b1', from: 1, count: 1 }]);
		expect(ran.map((op) => op.op)).toEqual(['arrange', 'tidy', 'connect']);
		expect(ran[2]).toEqual({ op: 'connect', links: [{ from: 'b1', to: 'p1' }] });
		// All pages: a dozen at a time, in one frame.
		ran.length = drew.length = 0;
		const all = await renderBlock(table(ran), pdf, ask, draws(30), 'all');
		expect(all.ids).toHaveLength(30);
		expect(drew.map((op) => [op.from, op.count])).toEqual([[1, 12], [13, 12], [25, 12]]);
		expect(ran.map((op) => op.op)).toEqual(['arrange', 'frame', 'tidy', 'connect']);
		expect(ran[1]).toMatchObject({ name: 'Pages of calm tech' });
		expect(ran[3]).toEqual({ op: 'connect', links: [{ from: 'b1', to: 'f1' }] });
		// A very long one stops at the most a table takes, and says how many are left.
		drew.length = 0;
		const long = await renderBlock(table([]), pdf, ask, draws(200), 'all');
		expect([long.ids.length, long.left]).toEqual([PDF_PAGES_ALL, 104]);
		expect(namesPdf(pdf.url)).toBe(true);
		expect(namesPdf('https://arxiv.org/pdf/1706.03762')).toBe(false);
		const refused = async (): Promise<RenderAnswer> => { throw new Error('Screenshots aren’t set up here.'); };
		expect(renderBlock(table([]), link, refused, async () => ({}))).rejects.toThrow('Screenshots aren’t set up here.');
	});

	test('what to render: this site’s pages in full, and only public https addresses', async () => {
		expect(await renderTarget({ env: {} }, 'https://caseyagollan.com', '/2026/a-post/', 'A post')).toEqual({ address: 'https://caseyagollan.com/2026/a-post/', title: 'A post', pdf: undefined });
		expect(await renderTarget({ env: {} }, 'https://caseyagollan.com', 'http://localhost:8787/')).toEqual({ error: 'Only public https addresses can be rendered.' });
	});
});

describe('a whole-page screenshot is shown at the size it is drawn', () => {
	const src = '/api/screenshot?url=https%3A%2F%2Fexample.com%2F&full=1';

	test('the lightest copy wide enough is chosen, and the capture itself only past the widest copy', () => {
		expect(screenshotWidth(57 * 3)).toBe(320);
		expect(screenshotWidth(320)).toBe(320);
		expect(screenshotWidth(500)).toBe(640);
		expect(screenshotWidth(961)).toBe(SCREENSHOT_FULL);
		expect(screenshotWidth(Infinity)).toBe(SCREENSHOT_FULL);
	});

	test('a touch screen never gets more pixels than it can hold, however far it zooms', () => {
		// The page that crashed a phone: 1280 by 11,013, a block 480 by 4130.
		const tall = 4130 / 480;
		expect(screenshotWidth(1440, tall, true)).toBe(960);
		expect(960 * 960 * tall).toBeLessThan(TOUCH_PIXELS);
		expect(screenshotWidth(1440, tall, false)).toBe(SCREENSHOT_FULL);
		// A very long page still has its lightest copy.
		expect(screenshotWidth(1440, 200, true)).toBe(320);
		// A short page is light whole.
		expect(screenshotWidth(1440, 2, true)).toBe(SCREENSHOT_FULL);
	});

	test('only the site’s whole-page screenshots are sized; a block drawn without a size gets the lightest copy', () => {
		expect(isFullScreenshot(src)).toBe(true);
		expect(isFullScreenshot('/api/screenshot?url=https%3A%2F%2Fexample.com%2F')).toBe(false);
		expect(isFullScreenshot('https://example.com/a.jpg?full=1')).toBe(false);
		expect(sizedPicture(src)).toBe(`${src}&w=320`);
		expect(sizedPicture(src, 640)).toBe(`${src}&w=640`);
		expect(sizedPicture(`${src}&w=320`, 960)).toBe(`${src}&w=960`);
		expect(sizedPicture(src, SCREENSHOT_FULL)).toBe(src);
		expect(sizedPicture('https://example.com/a.jpg', 320)).toBe('https://example.com/a.jpg');
		expect(sizedPicture(undefined)).toBeUndefined();
	});

	test('`&w=` names a kept copy, or the capture itself', () => {
		expect(copyWidth('320')).toBe(320);
		expect(copyWidth('400')).toBe(640);
		expect(copyWidth('1280')).toBeNull();
		expect(copyWidth(null)).toBeNull();
		expect(copyWidth('nonsense')).toBeNull();
	});

	// A JPEG's first bytes, enough for `jpegSize`: start of image, then a frame header.
	const jpeg = (width: number, height: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]).buffer;
	function bucket(files: Record<string, ArrayBuffer>) {
		return {
			files,
			async get(key: string) { const data = files[key]; return data ? { body: new Blob([data]).stream(), arrayBuffer: async () => data } : null; },
			async put(key: string, data: ArrayBuffer) { files[key] = data; }
		};
	}
	const kept = { key: 'screenshots/full/abc.jpg', width: 1280, height: 11013, bytes: 21, cached: true };
	const read = async (body: ReadableStream | ArrayBuffer) => jpegSize(body instanceof ArrayBuffer ? body : await new Response(body).arrayBuffer());

	test('a copy is made once and kept beside the capture', async () => {
		const made: number[] = [];
		const images = { input: () => ({ transform: ({ width }: { width: number }) => ({ output: async () => { made.push(width); return { response: () => new Response(jpeg(width, Math.round((width * 11013) / 1280))) }; } }) }) };
		const store = bucket({ [kept.key]: jpeg(1280, 11013) });
		const env = { SCREENSHOTS: store, IMAGES: images } as unknown as ScreenshotEnvironment;
		const first = await fullScreenshotCopy(env, kept, 320);
		expect(first?.copy).toBe(true);
		expect(await read(first!.body)).toEqual({ width: 320, height: 2753 });
		expect(Object.keys(store.files)).toContain('screenshots/full/abc.w320.jpg');
		const again = await fullScreenshotCopy(env, kept, 320);
		expect(await read(again!.body)).toEqual({ width: 320, height: 2753 });
		expect(made).toEqual([320]);
	});

	test('where a copy can’t be made, the capture itself is answered', async () => {
		const store = bucket({ [kept.key]: jpeg(1280, 11013) });
		const none = await fullScreenshotCopy({ SCREENSHOTS: store } as unknown as ScreenshotEnvironment, kept, 320);
		expect(none?.copy).toBe(false);
		expect(await read(none!.body)).toEqual({ width: 1280, height: 11013 });
		const refusing = { input: () => ({ transform: () => ({ output: async () => { throw new Error('too long'); } }) }) };
		const failed = await fullScreenshotCopy({ SCREENSHOTS: store, IMAGES: refusing } as unknown as ScreenshotEnvironment, kept, 640);
		expect(failed?.copy).toBe(false);
		expect(await read(failed!.body)).toEqual({ width: 1280, height: 11013 });
		expect(Object.keys(store.files)).toEqual([kept.key]);
	});
});
