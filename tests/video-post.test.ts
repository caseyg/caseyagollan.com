import { describe, expect, test } from 'bun:test';
import * as Automerge from '@automerge/automerge';
import { hubClient, type DraftDoc } from '../src/lib/server/publishing/drafts-hub';
import { uploadKey } from '../src/lib/server/publishing/media';
import { readMoov, videoFacts } from '../src/lib/server/video-post/file';
import { figureMarkdown, newState, resume, statusOf, step, VideoProblem, type Description, type VideoPostState, type VideoTools } from '../src/lib/server/video-post/job';
import { Followers } from '../src/lib/server/video-post/followers';
import { captionSoFar, heardSegments, readDescription, videoTools } from '../src/lib/server/video-post/tools';
import { paragraphs, plainMarkdown, sentences, settleWindow, withoutRepeat, type Segment } from '../src/lib/server/video-post/transcript';
import { arrangePost, postLayout, type PostLayout } from '../src/lib/video-layout';
import { clock, hasMoments, parseMoment, postVideos } from '../src/lib/video-post';
import { roundTrips } from '../src/lib/markdown-editor';
import { renderContentSync } from '../src/lib/utils/renderContent';
import { fakeHub } from './fixtures/otso-drafts-hub/fake-hub';

const ID = '1A2B3C4D-1111-4222-8333-444455556666';
const VIDEO = 'https://files.caseyagollan.com/publishing/2026/12/cc25db69-3c6a-4937-bbd7-90a3596b7b92.mp4';
const picture = (n: number) => `https://files.caseyagollan.com/publishing/2026/12/picture-${n}.webp`;

/** A sentence of `count` words that says which it is. */
const sentence = (name: string, count = 40) => `${name} ${Array.from({ length: count - 1 }, () => 'word').join(' ')}.`;

async function setup(body: string, options: { layout?: PostLayout; duration?: number; sound?: boolean; said?: Segment[]; same?: number[]; trouble?: (what: string, n: number) => void } = {}) {
	const { duration = 100, sound = true, said = [] } = options;
	const hub = fakeHub();
	const client = hubClient({ url: 'https://drafts.example/', fetch: hub.fetch, token: async () => 'site-token' });
	const text = (value: string) => new Automerge.ImmutableString(value);
	await client.merge(ID, Automerge.save(Automerge.from({ id: text(ID), type: text('article'), title: 'A video', body, meta: {}, created: 1, modified: 1, deleted: false } as unknown as Record<string, unknown>)));
	const calls: Record<string, number> = {};
	const count = (what: string) => { calls[what] = (calls[what] ?? 0) + 1; options.trouble?.(what, calls[what]); return calls[what]; };
	const heard: [number, number][] = [], frames: number[] = [], previous: (string | undefined)[] = [];
	const tools: VideoTools = {
		author: 'DeepSeek V4.1 Flash', now: () => 1_766_800_000_000,
		facts: async () => { count('facts'); return { duration, sound, size: { width: 1920, height: 1080 } }; },
		hear: async (start, length) => {
			count('hear'); heard.push([start, length]);
			return said.filter(one => one.end > start && one.start < start + length).map(one => ({ start: Math.max(0, one.start - start), end: Math.min(one.end, start + length) - start, text: one.text }));
		},
		frame: async at => { count('frame'); frames.push(Math.round(at)); return { data: new Uint8Array([Math.round(at)]), type: 'image/webp' }; },
		keep: async () => picture(count('keep')),
		kept: async () => ({ data: new Uint8Array([1]), type: 'image/webp' }),
		describe: async (shown, _said, before, writing): Promise<Description> => { count('describe'); writing?.(`Caption`); previous.push(before?.caption); return { same: !!options.same?.includes(shown.data[0]), alt: `Alt at ${shown.data[0]}`, caption: `Caption at ${shown.data[0]}` }; },
		read: async () => { count('read'); return client.document(ID); },
		merge: async changes => { const merged = await client.merge(ID, changes); count('merge'); return merged; }
	};
	const state = newState(VIDEO, options.layout);
	const text2 = async () => String((await hub.room(ID)).doc.body);
	/** Keeps going until the job is over, through a copy each time as storage would make. */
	const run = async (from: VideoPostState = state, each?: (state: VideoPostState) => Promise<void> | void) => {
		let now = from;
		for (let n = 0; n < 60; n++) {
			let stored = structuredClone(now);
			const next = await step(now, tools, async () => { stored = structuredClone(now); });
			now = stored;
			await each?.(now);
			if (next === 'over') break;
		}
		return now;
	};
	return { hub, tools, state, run, body: text2, heard, frames, previous, calls };
}

const TALK: Segment[] = [
	{ start: 0, end: 19, text: sentence('One') }, { start: 20, end: 40, text: sentence('Two') },
	{ start: 42, end: 61, text: sentence('Three') }, { start: 61, end: 80, text: sentence('Four') }, { start: 81, end: 99, text: sentence('Five') }
];

describe('what is said', () => {
	test('the words a piece of sound cuts off are left for the next one', () => {
		const heard = [{ start: 0, end: 40, text: 'A.' }, { start: 41, end: 60, text: 'B is cut' }];
		expect(settleWindow(heard, 0, 100)).toEqual({ kept: [heard[0]], next: 41 });
		// Nothing is cut when the piece ends in silence, or the video does.
		expect(settleWindow([heard[0]], 0, 100)).toEqual({ kept: [heard[0]], next: 60 });
		expect(settleWindow(heard, 0, 60)).toEqual({ kept: heard, next: 60 });
		// One long run of speech still moves on.
		expect(settleWindow([{ start: 0, end: 60, text: 'On and on' }], 0, 100).next).toBe(60);
	});

	test('paragraphs end at a long pause or a full sentence, and the last stays open until there is no more', () => {
		const { done, rest } = paragraphs(TALK, false);
		expect(done.map(one => [one.start, one.end])).toEqual([[0, 40], [42, 80]]);
		expect(rest).toEqual([TALK[4]]);
		expect(paragraphs(rest, true).done).toHaveLength(1);
		const paused = paragraphs([{ start: 0, end: 10, text: sentence('A', 30) }, { start: 13, end: 20, text: 'B.' }], true);
		expect(paused.done).toHaveLength(2);
	});

	test('a model’s segments are read as sentences, by its words’ times or spread over the segment', () => {
		expect(sentences([{ start: 0, end: 10, text: 'One two. Three' }, { start: 10, end: 14, text: 'four five.' }])).toEqual([
			{ start: 0, end: expect.closeTo(6.67, 1), text: 'One two.' }, { start: expect.closeTo(6.67, 1), end: 14, text: 'Three four five.' }
		]);
		expect(sentences([{ start: 0, end: 10, text: 'Hi. You', words: [{ word: ' Hi.', start: 1, end: 1.5 }, { word: ' You', start: 8, end: 9 }] }])).toEqual([{ start: 1, end: 1.5, text: 'Hi.' }, { start: 8, end: 9, text: 'You' }]);
	});

	test('words both pieces of sound hold are written once', () => {
		const piece = [{ start: 47, end: 60, text: 'the original source if it were clickable.' }, { start: 60, end: 62, text: 'Next.' }];
		expect(withoutRepeat(piece, 'Maybe that goes to the original source.').map(one => one.text)).toEqual(['if it were clickable.', 'Next.']);
		expect(withoutRepeat(piece, 'Something else.')).toEqual(piece);
		expect(withoutRepeat([{ start: 0, end: 1, text: 'Really good.' }], 'I liked it, really.')).toHaveLength(1);
	});

	test('someone talking slowly over what they show still gets a paragraph every 20 seconds or so', () => {
		const slow = Array.from({ length: 12 }, (_, index) => ({ start: index * 10, end: index * 10 + 9, text: 'About ten words are said here in these ten seconds.' }));
		expect(paragraphs(slow, true).done.map(one => one.end - one.start)).toEqual([29, 29, 29, 29]);
	});

	test('spoken words are Markdown that reads as said', () => {
		for (const words of ['Use *args and `code` in a <div> [here].', '1. is the first', '# is a hash', 'snake_case and 2 > 1', '- or a dash', 'It costs $5 \\ day']) {
			const html = renderContentSync(plainMarkdown(words), 'markdown').replace(/<\/?p>/g, '').trim();
			expect(html.replace(/&#x3C;/g, '<')).toBe(words);
		}
	});

	test('a speech model’s guesses over silence are dropped', () => {
		expect(heardSegments({ segments: [{ start: 0, end: 2, text: ' Hi. ', no_speech_prob: 0.1 }, { start: 2, end: 9, text: 'Thanks for watching!', no_speech_prob: 0.95 }] }, 60)).toEqual([{ start: 0, end: 2, text: 'Hi.' }]);
		expect(heardSegments({ text: 'Only text' }, 12)).toEqual([{ start: 0, end: 12, text: 'Only text' }]);
		expect(heardSegments({}, 12)).toEqual([]);
	});
});

describe('a video turned into a post', () => {
	test('the video stays first, then each paragraph with its captioned picture', async () => {
		const { run, state, body, heard, frames, previous } = await setup(`![My demo](${VIDEO})`, { said: TALK });
		const seen: string[] = [];
		const end = await run(state, now => { const status = statusOf(now); seen.push(status.state); });
		expect(end.state).toBe('done');
		expect(seen.filter((one, index) => one !== seen[index - 1])).toEqual(['words', 'pictures', 'done']);
		// The second piece starts where the first one's cut-off words did.
		expect(heard).toEqual([[0, 60], [42, 58]]);
		const blocks = (await body()).split('\n\n');
		expect(blocks[0]).toBe(`![My demo](${VIDEO})`);
		expect(blocks.map(block => block.match(/^(One|Three|Five|<figure>|!)/)?.[1])).toEqual(['!', 'One', '<figure>', 'Three', '<figure>', 'Five', '<figure>']);
		expect(frames).toEqual([20, 61, 90]);
		expect(blocks[2]).toBe(`<figure><img src="${picture(1)}" alt="Alt at 20"><figcaption><ai by="DeepSeek V4.1 Flash">Caption at 20</ai> <a href="${VIDEO}#t=20">0:20</a></figcaption></figure>`);
		expect(previous).toEqual([undefined, 'Caption at 20', 'Caption at 61']);
	});

	test('what Casey types meanwhile is kept, and each piece still finds its place', async () => {
		const { run, state, body, hub } = await setup(`Before it.\n\n![My demo](${VIDEO})\n\nAfter it.`, { said: TALK });
		let steps = 0;
		await run(state, async () => {
			steps++;
			if (steps === 2) await hub.edit(ID, doc => { Automerge.splice(doc as Automerge.Doc<unknown>, ['body'], 0, 0, 'Hello there. '); });
			if (steps === 3) await hub.edit(ID, doc => { const at = String(doc.body).indexOf('Three word'); Automerge.splice(doc as Automerge.Doc<unknown>, ['body'], at, 5, 'THREE'); });
		});
		const blocks = (await body()).split('\n\n');
		expect(blocks.map(block => block.match(/^(Hello|One|THREE|Five|<figure>|!|After)/)?.[1])).toEqual(['Hello', '!', 'One', '<figure>', 'THREE', '<figure>', 'Five', '<figure>', 'After']);
	});

	test('a paragraph deleted before its picture came takes the picture with it', async () => {
		const { run, state, body, hub } = await setup(`![My demo](${VIDEO})`, { said: TALK });
		let steps = 0;
		const end = await run(state, async () => {
			if (++steps === 3) await hub.edit(ID, doc => { const whole = String(doc.body), at = whole.indexOf('Three word'); Automerge.splice(doc as Automerge.Doc<unknown>, ['body'], at - 2, whole.indexOf('\n\n', at) - at + 2); });
		});
		expect(end.state).toBe('done');
		expect((await body()).split('\n\n').map(block => block.match(/^(One|Three|Five|<figure>|!)/)?.[1])).toEqual(['!', 'One', '<figure>', 'Five', '<figure>']);
	});

	test('a picture like the one before it is left out', async () => {
		const { run, state, body, calls } = await setup(`![My demo](${VIDEO})`, { said: TALK, same: [61] });
		await run();
		expect((await body()).match(/<figure>/g)).toHaveLength(2);
		expect(calls.keep).toBe(2);
		expect(state.video).toBe(VIDEO);
	});

	test('a video attached to the post writes under what is there, or into an empty text', async () => {
		const empty = await setup('', { said: TALK });
		await empty.run();
		expect((await empty.body()).startsWith('One word')).toBe(true);
		const some = await setup('My own words.\n', { said: TALK });
		await some.run();
		expect((await some.body()).startsWith('My own words.\n\nOne word')).toBe(true);
	});

	test('a video with nothing said in it is told in pictures, in order', async () => {
		for (const sound of [true, false]) {
			const { run, body, frames, calls } = await setup(`![](${VIDEO})`, { duration: 45, sound });
			expect((await run()).state).toBe('done');
			expect(frames).toEqual([8, 23, 38]);
			expect([...(await body()).matchAll(/#t=(\d+)/g)].map(match => match[1])).toEqual(['7', '22', '37']);
			expect(calls.hear ?? 0).toBe(sound ? 1 : 0);
		}
	});

	test('while it works it says which pictures are to come, where, and in what shape', async () => {
		const { run, state } = await setup(`![](${VIDEO})`, { said: TALK, same: [61] });
		const seen: string[][] = [];
		await run(state, now => {
			const status = statusOf(now);
			if (!('pictures' in status) || !status.pictures) return;
			expect(status.pictures.shape).toEqual({ width: 1920, height: 1080 });
			for (const { after } of status.pictures.list) { expect(after).toMatch(/^(One|Three|Five) word/); expect(after.length).toBeLessThanOrEqual(80); }
			seen.push(status.pictures.list.map(one => one.state));
		});
		expect(seen[0]).toEqual([]);
		expect(seen).toContainEqual(['waiting', 'waiting', 'waiting']);
	});

	const SIDE = (blocks: string[]) => blocks.map(block => block.match(/^(One|Three|Five|<figure[^>]*>|!|---|Mine)/)?.[1]);
	const RIGHT = '<figure class="align-right">';

	test('pictures go beside their paragraphs, with a divider after each pair', async () => {
		const { run, body } = await setup(`![](${VIDEO})\n\nMine.`, { said: TALK, layout: 'beside' });
		await run(undefined, now => { const status = statusOf(now); if ('pictures' in status) expect(status.pictures?.beside).toBe(true); });
		expect(SIDE((await body()).split('\n\n'))).toEqual(['!', RIGHT, 'One', '---', RIGHT, 'Three', '---', RIGHT, 'Five', '---', 'Mine']);
	});

	test('beside its words, a picture left out leaves them with the one before, and lost answers write nothing twice', async () => {
		const { run, body } = await setup(`![](${VIDEO})`, { said: TALK, layout: 'beside', same: [61], trouble: (what, n) => { if (what === 'merge' && (n === 1 || n === 3 || n === 5)) throw new Error('Lost the answer'); } });
		expect((await run()).state).toBe('done');
		expect(SIDE((await body()).split('\n\n'))).toEqual(['!', RIGHT, 'One', 'Three', '---', RIGHT, 'Five', '---']);
	});

	test('beside its words, a deleted paragraph takes its picture and divider with it', async () => {
		const { run, body, hub } = await setup(`![](${VIDEO})`, { said: TALK, layout: 'beside' });
		let cut = false;
		await run(undefined, async now => {
			if (cut || statusOf(now).state !== 'pictures') return;
			cut = true;
			const room = await hub.room(ID), text = String(room.doc.body), paragraph = text.split('\n\n').find(one => one.startsWith('Three'))!;
			const next = Automerge.change(Automerge.clone(room.doc), doc => { Automerge.splice(doc as never, ['body'], text.indexOf(paragraph), paragraph.length + 2); });
			await hubClient({ url: 'https://drafts.example/', fetch: hub.fetch, token: async () => 'site-token' }).merge(ID, Automerge.saveSince(next, Automerge.getHeads(room.doc)));
		});
		expect(SIDE((await body()).split('\n\n'))).toEqual(['!', RIGHT, 'One', '---', RIGHT, 'Five', '---']);
	});

	test('a finished post goes from one layout to the other and back', async () => {
		const { run, body } = await setup(`![](${VIDEO})`, { said: TALK, same: [61] });
		await run();
		const stacked = await body();
		expect(postLayout(stacked, VIDEO)).toBe('stacked');
		const beside = arrangePost(`Mine.\n\n${stacked}`, VIDEO, 'beside', () => ({ width: 1080, height: 2340 }));
		expect(SIDE(beside.split('\n\n'))).toEqual(['Mine', '!', '<figure class="align-right narrow">', 'One', 'Three', '---', '<figure class="align-right narrow">', 'Five', '---']);
		expect(postLayout(beside, VIDEO)).toBe('beside');
		expect(arrangePost(beside, VIDEO, 'beside')).toBe(beside);
		expect(arrangePost(beside, VIDEO, 'stacked')).toBe(`Mine.\n\n${stacked}`);
		expect(roundTrips(beside)).toBe(true);
	});

	test('changing the layout leaves everything else in the post alone', () => {
		const figure = `<figure><img src="${picture(1)}" alt="A"><figcaption><a href="${VIDEO}#t=9">0:09</a></figcaption></figure>`;
		const mine = '<figure class="align-right"><img src="/mine.webp" alt="Mine"></figure>';
		const post = `Before.\n\n${mine}\n\nWords.\n\n---\n\nOne.\n\n${figure}\n\n## After\n\n- A\n- B\n`;
		const beside = arrangePost(post, VIDEO, 'beside');
		expect(beside).toBe(`Before.\n\n${mine}\n\nWords.\n\n---\n\n${figure.replace('<figure>', RIGHT)}\n\nOne.\n\n## After\n\n- A\n- B\n`);
		expect(arrangePost(beside, VIDEO, 'stacked')).toBe(post);
		// A video with nothing said in it has pictures alone.
		expect(postLayout(`![](${VIDEO})\n\n${figure}\n\n${figure}`, VIDEO)).toBeUndefined();
	});

	test('a write that went through before it failed is not made twice', async () => {
		const { run, body } = await setup(`![](${VIDEO})`, { said: TALK, trouble: (what, n) => { if (what === 'merge' && (n === 1 || n === 3)) throw new Error('Lost the answer'); } });
		expect((await run()).state).toBe('done');
		const text = await body();
		expect(text.match(/One word/g)).toHaveLength(1);
		expect(text.match(/<figure>/g)).toHaveLength(3);
	});

	test('a job that keeps failing says where it stopped, and carries on from there', async () => {
		let broken = true;
		const { run, state, body } = await setup(`![](${VIDEO})`, { said: TALK, trouble: (what, n) => { if (broken && what === 'hear' && n > 1) throw new Error('Busy'); } });
		const failed = await run(state);
		expect(statusOf(failed)).toEqual({ video: VIDEO, state: 'failed', message: 'The transcript stopped at 0:42.' });
		broken = false;
		resume(failed);
		expect((await run(failed)).state).toBe('done');
		expect((await body()).match(/One word/g)).toHaveLength(1);
	});

	test('pictures that fail are counted at the end and tried again when asked', async () => {
		let broken = true;
		const { run, state, body } = await setup(`![](${VIDEO})`, { said: TALK, trouble: what => { if (broken && what === 'describe') throw new Error('Busy'); } });
		const failed = await run(state);
		expect(statusOf(failed)).toMatchObject({ state: 'failed', message: '3 pictures could not be added.' });
		broken = false;
		resume(failed);
		expect((await run(failed)).state).toBe('done');
		expect((await body()).split('\n\n').map(block => block.match(/^(One|Three|Five|<figure>|!)/)?.[1])).toEqual(['!', 'One', '<figure>', 'Three', '<figure>', 'Five', '<figure>']);
	});

	test('stopping, or deleting the draft, ends it with nothing more written', async () => {
		const stopped = await setup(`![](${VIDEO})`, { said: TALK });
		stopped.tools.hear = async () => { stopped.state.state = 'stopped'; return TALK; };
		await step(stopped.state, stopped.tools, async () => {});
		expect(await step(stopped.state, stopped.tools, async () => {})).toBe('over');
		expect(statusOf(stopped.state).state).toBe('stopped');
		expect(await stopped.body()).toBe(`![](${VIDEO})`);
		const gone = await setup(`![](${VIDEO})`, { said: TALK });
		await gone.hub.edit(ID, (doc: DraftDoc) => { doc.deleted = true; });
		expect((await gone.run()).state).toBe('stopped');
	});

	test('a video that can’t be used says why at once', async () => {
		const { run, calls } = await setup(`![](${VIDEO})`, { trouble: what => { if (what === 'facts') throw new VideoProblem('The video is longer than 10 minutes.'); } });
		expect(statusOf(await run())).toMatchObject({ state: 'failed', message: 'The video is longer than 10 minutes.' });
		expect(calls.facts).toBe(1);
	});
});

describe('the pieces it is made of', () => {
	test('the figure opens in the rich editor and keeps its mark and link on the page', () => {
		const figure = figureMarkdown(VIDEO, 83.4, picture(1), { alt: 'A "quoted" <screen>', caption: 'Tom & Jerry <3' }, 'DeepSeek V4.1 Flash');
		expect(roundTrips(`![](${VIDEO})\n\nWords.\n\n${figure}\n\nMore.`)).toBe(true);
		const html = renderContentSync(figure, 'markdown');
		expect(html).toContain('Tom &#x26; Jerry &#x3C;3</ai>');
		expect(html).toContain(`<a href="${VIDEO}#t=83">1:23</a>`);
	});

	test('an answer without a description is an error', () => {
		expect(readDescription('same: no\ncaption:\nalt: A page')).toEqual({ same: false, alt: 'A page', caption: '' });
		expect(() => readDescription('I can’t see it')).toThrow();
		expect(() => readDescription(undefined)).toThrow();
	});

	test('a caption is told as it is written, and none for a picture like the last', async () => {
		expect(captionSoFar('same: no\ncap')).toBe('');
		expect(captionSoFar('same: no\ncaption: A page of')).toBe('A page of');
		expect(captionSoFar('same: yes\ncaption: A page of')).toBe('');
		const pieces = ['same: no\ncap', 'tion: A page', ' of links\nalt: Links', ' on a page'];
		const stream = new ReadableStream<Uint8Array>({ start(controller) { for (const content of pieces) controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`)); controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n')); controller.close(); } });
		const told: string[] = [];
		const tools = videoTools({ publishing: { me: 'https://caseyagollan.com/', mediaBaseUrl: 'https://files.caseyagollan.com/' }, ai: { run: async () => stream }, hub: { url: 'https://drafts.example/', token: async () => '' }, draft: 'd', video: VIDEO } as never);
		expect(await tools.describe({ data: new Uint8Array([1]), type: 'image/webp' } as never, 'Links', undefined, (caption) => told.push(caption))).toEqual({ same: false, caption: 'A page of links', alt: 'Links on a page' });
		expect(told).toEqual(['A page', 'A page of links']);
	});

	test('a page that follows a job is sent each piece of news until it is over', async () => {
		const followers = new Followers(), stream = followers.join({ status: null });
		followers.tell({ caption: { at: 3, text: 'A page', by: 'A model' } });
		followers.close();
		followers.tell({ status: null });
		expect((await new Response(stream).text()).trim().split('\n').map((line) => JSON.parse(line))).toEqual([{ status: null }, { caption: { at: 3, text: 'A page', by: 'A model' } }]);
	});

	test('moments are clocks and media fragments', () => {
		expect([0, 8.9, 83, 3723].map(clock)).toEqual(['0:00', '0:08', '1:23', '1:02:03']);
		expect(parseMoment(`${VIDEO}#t=83`)).toEqual({ video: VIDEO, seconds: 83 });
		expect(parseMoment(VIDEO)).toBeNull();
		expect(hasMoments(`<a href="${VIDEO}#t=83">`, VIDEO)).toBe(true);
	});

	test('the videos of a post are those attached and those on a line of their own', () => {
		const other = VIDEO.replace('cc25', 'dd25');
		expect(postVideos([VIDEO], `Words\n\n![Second](${other})\n\n![](${VIDEO})\n![](blob:https://x/1)\n![](https://x.example/a.webm)`)).toEqual([{ url: VIDEO, name: '' }, { url: other, name: 'Second' }]);
	});

	test('only this site’s uploads have a place in storage', () => {
		const config = { me: 'https://caseyagollan.com/', mediaBaseUrl: 'https://files.caseyagollan.com/' };
		const key = '2026/12/cc25db69-3c6a-4937-bbd7-90a3596b7b92.mp4';
		expect(uploadKey(config, VIDEO)).toBe(`publishing/${key}`);
		expect(uploadKey(config, `https://caseyagollan.com/media/${key}`)).toBe(`publishing/${key}`);
		for (const bad of [`https://evil.example/publishing/${key}`, `https://files.caseyagollan.com/private/${key}`, `${VIDEO}?x`, 'https://files.caseyagollan.com/publishing/../secret.mp4', 'no']) expect(uploadKey(config, bad)).toBeUndefined();
	});

	test('a video’s length and sound come from its index, wherever that is in the file', async () => {
		const box = (type: string, ...parts: Uint8Array[]) => {
			const size = 8 + parts.reduce((sum, part) => sum + part.length, 0), out = new Uint8Array(size);
			new DataView(out.buffer).setUint32(0, size);
			out.set(new TextEncoder().encode(type), 4);
			parts.reduce((at, part) => { out.set(part, at); return at + part.length; }, 8);
			return out;
		};
		const mvhd = new Uint8Array(100); new DataView(mvhd.buffer).setUint32(12, 600); new DataView(mvhd.buffer).setUint32(16, 37500);
		const handler = (kind: string) => { const bytes = new Uint8Array(24); bytes.set(new TextEncoder().encode(kind), 8); return box('trak', box('mdia', box('hdlr', bytes))); };
		const file = (...tracks: string[]) => new Uint8Array([...box('ftyp', new Uint8Array(8)), ...box('mdat', new Uint8Array(5000)), ...box('moov', box('mvhd', mvhd), ...tracks.map(handler))]);
		const read = (bytes: Uint8Array) => async (offset: number, length: number) => (offset < bytes.length ? bytes.slice(offset, offset + length) : undefined);
		expect(videoFacts((await readMoov(read(file('vide', 'soun'))))!)).toEqual({ duration: 62.5, sound: true });
		expect(videoFacts((await readMoov(read(file('vide'))))!)).toEqual({ duration: 62.5, sound: false });
		expect(await readMoov(read(new Uint8Array(40)))).toBeUndefined();
	});
});
