import { describe, expect, test } from 'bun:test';
import { cutPicture, cutSound, cutStream, readTracks, type Cut } from '../src/lib/server/video-post/cut';
import { readMoov, videoFacts } from '../src/lib/server/video-post/file';
import { VideoProblem } from '../src/lib/server/video-post/job';
import { videoTools } from '../src/lib/server/video-post/tools';

/** A phone's recording: a second of film whose index comes after it. */
const clip = new Uint8Array(await Bun.file(new URL('./fixtures/clip.mov', import.meta.url)).arrayBuffer());
const moovOf = async (file: Uint8Array) => (await readMoov(async (offset, length) => file.slice(offset, offset + length)))!;
const tracks = readTracks(await moovOf(clip));
const made = async (cut: Cut) => new Uint8Array(await new Response(cutStream(cut, async ({ offset, length }) => new Response(clip.slice(offset, offset + length)).body!)).arrayBuffer());
type Track = NonNullable<typeof tracks.picture>;
const sample = (file: Uint8Array, track: Track, at: number) => [...file.slice(track.offset[at], track.offset[at] + track.size[at])];

describe('cutting a long video', () => {
	test('a picture’s cut holds the original’s own frames, from one that stands alone', async () => {
		const track = tracks.picture!;
		const wanted = Math.floor(track.time.length * 0.7), moment = track.delay + (track.time[wanted] + track.shift[wanted] - track.skip) / track.scale + 0.001;
		const cut = cutPicture(track, moment)!;
		const file = await made(cut);
		expect(file.length).toBe(cut.size);
		const copy = readTracks(await moovOf(file)).picture!;
		const count = copy.time.length, first = wanted - count + 1;
		expect(sample(file, copy, 0)).toEqual(sample(clip, track, first));
		expect(sample(file, copy, count - 1)).toEqual(sample(clip, track, wanted));
		expect(track.keys ? [...track.keys].includes(first) : true).toBe(true);
		expect(cut.at).toBeGreaterThanOrEqual(0);
		expect(cut.at).toBeLessThan(videoFacts(await moovOf(file))!.duration + 0.001);
	});

	test('a cut of sound has a picture with it, as long as the sound', async () => {
		const cut = cutSound(tracks, 0.2, 0.5)!;
		const file = await made(cut), facts = videoFacts(await moovOf(file))!, copy = readTracks(await moovOf(file));
		expect(facts.sound).toBe(true);
		expect(facts.duration).toBeCloseTo(0.5, 1);
		expect(copy.picture!.time.length).toBe(1);
		const from = [...tracks.sound!.offset].findIndex((_, at) => tracks.sound!.size[at] === copy.sound!.size[0] && sample(clip, tracks.sound!, at).join() === sample(file, copy.sound!, 0).join());
		expect(from).toBeGreaterThan(0);
		for (let at = 0; at < copy.sound!.time.length; at++) expect(sample(file, copy.sound!, at)).toEqual(sample(clip, tracks.sound!, from + at));
	});

	test('storage failing fails the cut', async () => {
		const stream = cutStream(cutSound(tracks, 0, 0.5)!, async () => { throw new Error('gone'); });
		await expect(new Response(stream).arrayBuffer()).rejects.toThrow('gone');
	});

	/** The tools over a bucket holding the clip, said to be `size` bytes; `given` is what Media Transformations was handed. */
	function over(file: Uint8Array<ArrayBuffer>, size = file.length) {
		const given: { bytes: number; time: string }[] = [];
		const bucket = {
			head: async () => ({ size }),
			get: async (_: string, options?: { range?: { offset: number; length: number } }) => new Response(options?.range ? file.slice(options.range.offset, options.range.offset + options.range.length) : file)
		};
		const media = { input: (body: ReadableStream) => ({ transform: () => ({ output: ({ time }: { time: string }) => ({ response: async () => { given.push({ bytes: (await new Response(body).arrayBuffer()).byteLength, time }); return new Response('jpg'); } }) }) }) };
		return { given, tools: videoTools({ publishing: { me: 'https://caseyagollan.com/' }, bucket, media, ai: {}, hub: { url: 'https://drafts.example/', token: async () => '' }, draft: 'd', video: 'https://caseyagollan.com/media/2026/12/11111111-1111-4111-8111-111111111111.mov' } as never) };
	}

	test('a small video is handed over whole, a large one in cuts', async () => {
		const small = over(clip);
		await small.tools.frame(0.5);
		expect(small.given).toEqual([{ bytes: clip.length, time: '0.500s' }]);
		const large = over(clip, 800_000_000);
		expect((await large.tools.facts()).duration).toBeGreaterThan(0);
		await large.tools.frame(0.5);
		expect(large.given[0].bytes).toBe(cutPicture(tracks.picture!, 0.5)!.size);
	});

	test('a video over two hours, or a large one whose index can’t be cut from, is refused for good', async () => {
		const at = (moov: Uint8Array, name: string) => Buffer.from(moov).indexOf(name);
		const long = clip.slice();
		new DataView(long.buffer).setUint32(at(long, 'mvhd') + 20, 0x7fffffff);
		await expect(over(long).tools.facts()).rejects.toBeInstanceOf(VideoProblem);
		const bare = clip.slice();
		for (let place = at(bare, 'stsz'); place >= 0; place = at(bare, 'stsz')) bare[place] = 120;
		await expect(over(bare, 800_000_000).tools.facts()).rejects.toThrow('The video could not be read.');
	});
});
