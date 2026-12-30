import { describe, expect, test } from 'bun:test';
import { aroundTalking, betweenWords, exactClock, findPauses, isAll, readSound, replaceVideo } from '../src/lib/video-trim';

const RATE = 16000;
/** Sound with a low rumble all through, talking (a wavering tone with overtones) and taps where told. */
function recording(length: number, talking: [number, number][], taps: number[] = [], rumble = 0.2) {
	const samples = new Float32Array(length * RATE);
	let seed = 1;
	const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.002;
	for (let at = 0; at < samples.length; at++) {
		const time = at / RATE;
		samples[at] = noise() + rumble * Math.sin(2 * Math.PI * 45 * time);
		if (talking.some(([start, end]) => time >= start && time < end)) samples[at] += (0.1 + 0.05 * Math.sin(2 * Math.PI * 4 * time)) * (Math.sin(2 * Math.PI * 440 * time) + Math.sin(2 * Math.PI * 1300 * time));
		if (taps.some(tap => time >= tap && time < tap + 0.02)) samples[at] += 0.4 * Math.sin(2 * Math.PI * 900 * time);
	}
	return samples;
}

describe('where nobody is talking', () => {
	const samples = recording(10, [[2, 4], [5, 7.5]], [0.6, 9.2]);
	const pauses = findPauses(samples, RATE);

	test('is found under a rumble louder than the words, and a tap is not talking', () => {
		expect(pauses).toHaveLength(3);
		expect(pauses[0].start).toBe(0);
		expect(pauses[0].end).toBeGreaterThan(1.6);
		expect(pauses[0].end).toBeLessThanOrEqual(2);
		expect(pauses[1].start).toBeGreaterThanOrEqual(4);
		expect(pauses[1].end).toBeLessThanOrEqual(5);
		expect(pauses[2].start).toBeGreaterThanOrEqual(7.5);
		expect(pauses[2].end).toBeCloseTo(10, 1);
	});

	test('no cut lands in the words', () => {
		for (let time = 0; time <= 10; time += 0.05) {
			const cut = betweenWords(time, pauses);
			expect((cut > 2 && cut < 4) || (cut > 5 && cut < 7.5)).toBe(false);
		}
	});

	test('the first trim keeps every word and little else', () => {
		const { start, end } = aroundTalking(pauses, 10);
		expect(start).toBeGreaterThan(1.3);
		expect(start).toBeLessThanOrEqual(2);
		expect(end).toBeGreaterThanOrEqual(7.5);
		expect(end).toBeLessThan(8.5);
		// The picture often outlasts the sound a little.
		expect(aroundTalking(pauses, 10.06).end).toBe(end);
	});

	test('a silent video stays whole, as does one talked through', () => {
		for (const samples of [new Float32Array(5 * RATE), recording(5, [[0, 5]])]) expect(isAll(aroundTalking(findPauses(samples, RATE), 5), 5)).toBe(true);
	});

	test('the waveform is a hundred points a second, up to 1', () => {
		const { peaks } = readSound(samples, RATE);
		expect(peaks).toHaveLength(1000);
		expect(Math.max(...peaks)).toBe(1);
	});
});

test('a cut at the edge of a pause steps on to the next one', () => {
	const pauses = [{ start: 0, end: 1 }, { start: 3, end: 4 }];
	expect(betweenWords(0.5, pauses)).toBe(0.5);
	expect(betweenWords(1.05, pauses)).toBe(1);
	expect(betweenWords(1.05, pauses, 1)).toBe(3);
	expect(betweenWords(2.95, pauses, -1)).toBe(1);
	expect(betweenWords(4.05, pauses, 1)).toBe(4.05);
});

test('a cut is named to the hundredth of a second', () => {
	expect(exactClock(63.418)).toBe('1:03.42');
	expect(exactClock(0)).toBe('0:00.00');
	expect(exactClock(59.999)).toBe('1:00.00');
});

describe('a post whose video got shorter', () => {
	const from = 'https://files.example.com/a.mp4', to = 'https://files.example.com/b.mp4';

	test('plays the new one, and its links go to the same moments', () => {
		expect(replaceVideo(`![](${from})\n\nWords [0:42](${from}#t=42) and [the menu](${from}#t=50).`, from, to, -2, 100))
			.toBe(`![](${to})\n\nWords [0:40](${to}#t=40) and [the menu](${to}#t=48).`);
		expect(replaceVideo(`<figcaption>Menu <a href="${from}#t=42">0:42</a></figcaption>`, from, to, -2, 100))
			.toBe(`<figcaption>Menu <a href="${to}#t=40">0:40</a></figcaption>`);
	});

	test('a moment that was cut away becomes the nearest one left', () => {
		expect(replaceVideo(`[0:01](${from}#t=1) [1:39](${from}#t=99)`, from, to, -2, 90)).toBe(`[0:00](${to}#t=0) [1:30](${to}#t=90)`);
	});

	test('other videos are left alone', () => {
		const text = '![](https://files.example.com/other.mp4) [0:42](https://files.example.com/other.mp4#t=42)';
		expect(replaceVideo(text, from, to, -2, 100)).toBe(text);
	});
});
