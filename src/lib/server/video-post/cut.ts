/**
 * Cuts a short piece out of a long video without re-encoding it: a small MP4 whose index is written
 * afresh and whose sound or pictures are the original's own bytes, read from storage as they are
 * passed on. Cloudflare's Media Transformations takes files under 100 MB and 10 minutes, so a longer
 * video is given to it a piece at a time. Only the video's index (`moov`) is ever in memory.
 */

/** A part of the original file. */
export interface Run { offset: number; length: number }
/** A small MP4: `head`, then these parts of the original in order. */
export interface Cut { head: Uint8Array; runs: Run[]; size: number; /** The moment asked for, in seconds from the start of the cut. */ at: number }

interface Track {
	kind: 'vide' | 'soun';
	/** Units in a second. */
	scale: number;
	/** What turns a moment of the film into one of the track's: seconds the track starts late, and where in it that is. */
	delay: number;
	skip: number;
	/** Boxes carried over as they are. */
	tkhd: Uint8Array;
	hdlr: Uint8Array;
	mediaHead: Uint8Array;
	stsd: Uint8Array;
	/** For each sample, in the order they are decoded: when, for how long, how much later it is shown, where it is and how large. */
	time: Float64Array;
	lasts: Uint32Array;
	shift: Int32Array;
	offset: Float64Array;
	size: Uint32Array;
	/** Samples that can be drawn without those before them; undefined when all can. */
	keys?: Uint32Array;
}

export interface Tracks { picture?: Track; sound?: Track }

/** The most Media Transformations takes, with room to spare. */
const MOST = 95 * 1000 * 1000;
/** Parts of the original closer than this are read as one, with what lies between them. */
const NEAR = 1024 * 1024;

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** The boxes inside `bytes`, whole and by name. */
function* boxesIn(bytes: Uint8Array, from = 0): Generator<{ type: string; box: Uint8Array; body: Uint8Array }> {
	const view = viewOf(bytes);
	for (let at = from; at + 8 <= bytes.length;) {
		let size = view.getUint32(at), header = 8;
		if (size === 1 && at + 16 <= bytes.length) { size = Number(view.getBigUint64(at + 8)); header = 16; }
		else if (size === 0) size = bytes.length - at;
		if (size < header || at + size > bytes.length) return;
		yield { type: String.fromCharCode(...bytes.subarray(at + 4, at + 8)), box: bytes.subarray(at, at + size), body: bytes.subarray(at + header, at + size) };
		at += size;
	}
}
const find = (bytes: Uint8Array | undefined, type: string) => { if (bytes) for (const one of boxesIn(bytes)) if (one.type === type) return one; return undefined; };

/** A table of 32-bit numbers, `wide` to a row, after a box's version, flags and count. */
function table(body: Uint8Array | undefined, wide: number): (row: number, column: number) => number {
	const view = body && viewOf(body);
	return (row, column) => view!.getUint32(8 + (row * wide + column) * 4);
}
const rowsOf = (body: Uint8Array | undefined, at = 4) => (body && body.length >= at + 4 ? viewOf(body).getUint32(at) : 0);

function readTrack(trak: Uint8Array, movieScale: number): Track | undefined {
	const mdia = find(trak, 'mdia')?.body, minf = find(mdia, 'minf')?.body, stbl = find(minf, 'stbl')?.body;
	const tkhd = find(trak, 'tkhd')?.box, mdhd = find(mdia, 'mdhd')?.body, hdlr = find(mdia, 'hdlr'), stsd = find(stbl, 'stsd')?.box;
	if (!stbl || !tkhd || !mdhd || !hdlr || !stsd) return undefined;
	const kind = String.fromCharCode(...hdlr.body.subarray(8, 12));
	if (kind !== 'vide' && kind !== 'soun') return undefined;
	const mediaHead = (find(minf, 'vmhd') ?? find(minf, 'smhd'))?.box;
	const scale = viewOf(mdhd).getUint32(mdhd[0] === 1 ? 20 : 12);
	const stsz = find(stbl, 'stsz')?.body, stts = find(stbl, 'stts')?.body, stsc = find(stbl, 'stsc')?.body, ctts = find(stbl, 'ctts')?.body, stss = find(stbl, 'stss')?.body;
	const wide = find(stbl, 'co64')?.body, chunks = wide ?? find(stbl, 'stco')?.body;
	const count = rowsOf(stsz, 8);
	if (!mediaHead || !scale || !count || !stsz || !stts || !stsc || !chunks) return undefined;

	const track: Track = { kind, scale, delay: 0, skip: 0, tkhd, hdlr: hdlr.box, mediaHead, stsd, time: new Float64Array(count), lasts: new Uint32Array(count), shift: new Int32Array(count), offset: new Float64Array(count), size: new Uint32Array(count) };
	const same = viewOf(stsz).getUint32(4), sizes = viewOf(stsz);
	for (let at = 0; at < count; at++) track.size[at] = same || sizes.getUint32(12 + at * 4);
	const times = table(stts, 2);
	for (let row = 0, at = 0, time = 0; row < rowsOf(stts); row++) for (let left = times(row, 0); left > 0 && at < count; left--, at++) { track.time[at] = time; track.lasts[at] = times(row, 1); time += times(row, 1); }
	const shifts = table(ctts, 2);
	// Signed in the box's second version, and written so by some in its first.
	for (let row = 0, at = 0; row < rowsOf(ctts); row++) for (let left = shifts(row, 0); left > 0 && at < count; left--, at++) track.shift[at] = shifts(row, 1) | 0;
	const groups = table(stsc, 3), chunkView = viewOf(chunks), chunkCount = rowsOf(chunks);
	for (let chunk = 0, row = 0, at = 0; chunk < chunkCount && at < count; chunk++) {
		while (row + 1 < rowsOf(stsc) && groups(row + 1, 0) <= chunk + 1) row++;
		let place = wide ? Number(chunkView.getBigUint64(8 + chunk * 8)) : chunkView.getUint32(8 + chunk * 4);
		for (let left = groups(row, 1); left > 0 && at < count; left--, at++) { track.offset[at] = place; place += track.size[at]; }
	}
	if (stss) { const keys = table(stss, 1); track.keys = Uint32Array.from({ length: rowsOf(stss) }, (_, row) => keys(row, 0) - 1); }

	const elst = find(find(trak, 'edts')?.body, 'elst')?.body;
	if (elst) {
		const view = viewOf(elst), long = elst[0] === 1, row = long ? 20 : 12;
		for (let index = 0; index < rowsOf(elst); index++) {
			const at = 8 + index * row;
			const length = long ? Number(view.getBigUint64(at)) : view.getUint32(at), start = long ? Number(view.getBigInt64(at + 8)) : view.getInt32(at + 4);
			if (start >= 0) { track.skip = start; break; }
			track.delay += length / movieScale;
		}
	}
	return track;
}

/** A video's tracks from its `moov` box, or nothing when its index isn't one this can read (a fragmented file keeps none). */
export function readTracks(moov: Uint8Array): Tracks {
	const inside = find(moov, 'moov')?.body, mvhd = find(inside, 'mvhd')?.body;
	if (!inside || !mvhd) return {};
	const scale = viewOf(mvhd).getUint32(mvhd[0] === 1 ? 20 : 12) || 1;
	const tracks = [...boxesIn(inside)].filter((one) => one.type === 'trak').flatMap((one) => readTrack(one.body, scale) ?? []);
	return { picture: tracks.find((one) => one.kind === 'vide'), sound: tracks.find((one) => one.kind === 'soun') };
}

const join = (parts: Uint8Array[]) => {
	const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let at = 0;
	for (const part of parts) { all.set(part, at); at += part.length; }
	return all;
};
const numbers = (...list: number[]) => { const bytes = new Uint8Array(list.length * 4), view = viewOf(bytes); list.forEach((value, index) => view.setUint32(index * 4, value)); return bytes; };
const box = (type: string, ...parts: Uint8Array[]) => { const body = join(parts); return join([numbers(body.length + 8), new TextEncoder().encode(type), body]); };

/** Numbers that repeat, as rows of how many and which. */
function runLengths(values: ArrayLike<number>): number[] {
	const rows: number[] = [];
	for (let at = 0; at < values.length; at++) if (at && values[at] === values[at - 1]) rows[rows.length - 2]++; else rows.push(1, values[at] >>> 0);
	return rows;
}

/** Samples `first` to `last` of a track. */
interface Part { track: Track; first: number; last: number; /** Shows its one sample for this many seconds. */ hold?: number }

/** Where the parts' samples lie in the original, those near each other read as one. */
function runsOf(parts: Part[], near: number): Run[] {
	const samples = parts.flatMap(({ track, first, last }) => Array.from({ length: last - first + 1 }, (_, index) => ({ offset: track.offset[first + index], length: track.size[first + index] }))).sort((a, b) => a.offset - b.offset);
	const runs: Run[] = [];
	for (const { offset, length } of samples) {
		const run = runs.at(-1);
		if (run && offset - (run.offset + run.length) <= near) run.length = Math.max(run.length, offset + length - run.offset);
		else runs.push({ offset, length });
	}
	return runs;
}

/** The film's clock in a cut, in units to a second. */
const CLOCK = 1000;
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000];

/** A part's `trak` box, its samples at `places` in the new file, and how long it is in the film's clock. */
function trakBox({ track, first, last, hold }: Part, id: number, places: number[]): { trak: Uint8Array; length: number } {
	const lasts = hold ? Uint32Array.of(Math.round(hold * track.scale)) : track.lasts.slice(first, last + 1), shift = track.shift.slice(first, last + 1);
	const keys = track.keys && Array.from(track.keys).filter((key) => key >= first && key <= last).map((key) => key - first + 1);
	let decoded = 0, ends = 0;
	// One shown late can be decoded early, so the end is where the last one shown ends.
	lasts.forEach((one, index) => { ends = Math.max(ends, decoded + shift[index] + one - shift[0]); decoded += one; });
	const length = Math.ceil((ends / track.scale) * CLOCK);
	const tkhd = track.tkhd.slice(), view = viewOf(tkhd);
	if (tkhd[8] === 1) { view.setUint32(28, id); view.setBigUint64(36, BigInt(length)); } else { view.setUint32(20, id); view.setUint32(28, length); }
	const times = runLengths(lasts), shifts = runLengths(shift);
	const trak = box('trak', tkhd,
		// Starts as the first sample is shown, however much later than it is decoded that is.
		box('edts', box('elst', numbers(0, 1, length, Math.max(0, shift[0]), 0x10000))),
		box('mdia', box('mdhd', numbers(0, 0, 0, track.scale, decoded, 0x55c40000)), track.hdlr,
			box('minf', track.mediaHead, box('dinf', box('dref', numbers(0, 1), box('url ', numbers(1)))),
				box('stbl', track.stsd,
					box('stts', numbers(0, times.length / 2, ...times)),
					...(shift.some(Boolean) ? [box('ctts', numbers(0x1000000, shifts.length / 2, ...shifts))] : []),
					...(keys ? [box('stss', numbers(0, keys.length, ...keys))] : []),
					box('stsc', numbers(0, 1, 1, 1, 1)),
					box('stsz', numbers(0, 0, lasts.length, ...track.size.subarray(first, last + 1))),
					box('stco', numbers(0, places.length, ...places))))));
	return { trak, length };
}

/** Parts of tracks as a file of their own, or nothing when it would be too large. */
function cut(parts: Part[], at: number): Cut | undefined {
	const sizeOf = (runs: Run[]) => runs.reduce((sum, run) => sum + run.length, 0);
	let runs = runsOf(parts, NEAR);
	if (sizeOf(runs) > MOST) runs = runsOf(parts, 0);
	const bytes = sizeOf(runs);
	if (bytes > MOST) return undefined;

	const ftyp = box('ftyp', new TextEncoder().encode('isom'), numbers(0x200), new TextEncoder().encode('isomiso2avc1mp41'));
	const moov = (placeOf: (offset: number) => number) => {
		const traks = parts.map((part, index) => trakBox(part, index + 1, Array.from(part.track.offset.subarray(part.first, part.last + 1), placeOf)));
		const length = Math.max(...traks.map((one) => one.length));
		return box('moov', box('mvhd', numbers(0, 0, 0, CLOCK, length, 0x10000, 0x01000000, 0, 0, ...MATRIX, 0, 0, 0, 0, 0, 0, parts.length + 1)), ...traks.map((one) => one.trak));
	};
	// Written once to learn how long it is, since where the samples are depends on that.
	const starts: number[] = [];
	runs.reduce((sum, run) => { starts.push(sum); return sum + run.length; }, ftyp.length + moov(() => 0).length + 8);
	const offsets = runs.map((one) => one.offset);
	const placeOf = (offset: number) => { const run = lastUpTo(offsets, offset); return starts[run] + offset - runs[run].offset; };
	const head = join([ftyp, moov(placeOf), numbers(bytes + 8), new TextEncoder().encode('mdat')]);
	return { head, runs, size: head.length + bytes, at };
}

/** The last place in ascending `values` that is `value` or less; the first when none is. */
function lastUpTo(values: ArrayLike<number>, value: number): number {
	let low = 0, high = values.length - 1;
	while (low < high) { const middle = (low + high + 1) >> 1; if (values[middle] <= value) low = middle; else high = middle - 1; }
	return low;
}
/** A moment of the film, in the track's own units. */
const inTrack = (track: Track, seconds: number) => Math.max(0, seconds - track.delay) * track.scale + track.skip;

/** The last picture up to sample `at` that can be drawn on its own; -1 when the first ones can't. */
function keyBefore(track: Track, at: number): number {
	if (!track.keys?.length) return track.keys ? -1 : at;
	const key = track.keys[lastUpTo(track.keys, at)];
	return key <= at ? key : -1;
}

/** The sound from `start` for `length` seconds, with one picture held over it: Media Transformations takes nothing without a picture. */
export function cutSound({ picture, sound }: Tracks, start: number, length: number): Cut | undefined {
	if (!sound || !picture) return undefined;
	const first = lastUpTo(sound.time, inTrack(sound, start)), last = Math.max(first, lastUpTo(sound.time, inTrack(sound, start + length) - 1));
	const key = Math.max(0, keyBefore(picture, lastUpTo(picture.time, inTrack(picture, start))));
	return cut([{ track: picture, first: key, last: key, hold: length }, { track: sound, first, last }], 0);
}

/** How many samples may be decoded after one that is shown before them. */
const REORDERED = 16;

/** What it takes to draw the picture on screen at a moment: from the last picture that stands alone to that one. */
export function cutPicture(track: Track, moment: number): Cut | undefined {
	const wanted = inTrack(track, moment), shown = (at: number) => track.time[at] + track.shift[at];
	const near = lastUpTo(track.time, wanted);
	let target = -1;
	for (let at = Math.max(0, near - REORDERED); at <= Math.min(track.time.length - 1, near + REORDERED); at++) if (shown(at) <= wanted && (target < 0 || shown(at) > shown(target))) target = at;
	if (target < 0) target = near;
	const key = keyBefore(track, target);
	if (key < 0) return undefined;
	const at = (shown(target) - shown(key) + Math.min(track.lasts[target], track.scale / 30) / 2) / track.scale;
	// A picture that needs too many before it is the last that stands alone instead.
	return cut([{ track, first: key, last: target }], Math.max(0, at)) ?? cut([{ track, first: key, last: key }], 0);
}

/** A cut as one stream, its parts read from the original one after another. */
export function cutStream({ head, runs }: Cut, read: (run: Run) => Promise<ReadableStream<Uint8Array>>): ReadableStream<Uint8Array> {
	const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
	void (async () => {
		const writer = writable.getWriter();
		try { await writer.write(head); writer.releaseLock(); for (const run of runs) await (await read(run)).pipeTo(writable, { preventClose: true }); await writable.close(); }
		catch (cause) { await writable.abort(cause).catch(() => {}); }
	})();
	return readable;
}
