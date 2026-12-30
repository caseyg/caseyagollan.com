/**
 * Cuts a video's start and end off in the browser, with Mediabunny (https://mediabunny.dev). It is
 * large, so this file is loaded only when a cut is made.
 *
 * The sound is never encoded again, nor is the picture where it needn't be: a video can only start
 * at a key frame, so one cut anywhere else has its picture encoded anew, by the device's own encoder.
 */
import { BlobSource, BufferTarget, Conversion, ConversionCanceledError, EncodedPacketSink, Input, MATROSKA, Mp4OutputFormat, MP4, Output, QTFF, StreamTarget, WEBM, WebMOutputFormat, canEncodeVideo, type ConversionVideoOptions } from 'mediabunny';
import type { Trim } from './video-trim';

/** How far, in seconds, a cut may be from where it was put to spare the encoding: less than a frame or two. */
const NEAR = 0.05;
/** Seconds of sound the start may lose to a packet it can't begin inside of. */
const PACKET = 0.2;
/** A video encoded anew stays under this, or under the size it had. */
const MOST_BYTES = 90_000_000;
/** One larger than this is written to disk as it is cut, not held in memory. */
const IN_MEMORY = 200_000_000;

const UNABLE = 'This browser can’t cut this video.';

/** An empty file on the browser's own disk, and undefined where it has none to write to. Ones from other days are thrown away. */
async function scratch(name: string) {
	try {
		const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle('trimmed-videos', { create: true });
		for await (const old of (folder as unknown as { keys(): AsyncIterable<string> }).keys()) if (Number(old.split('-')[0]) < Date.now() - 86_400_000) await folder.removeEntry(old).catch(() => {});
		const handle = await folder.getFileHandle(`${Date.now()}-${name}`, { create: true });
		return { handle, writable: await handle.createWritable() };
	} catch { return undefined; }
}

/** Resolves with a file of the same kind holding only what is between the cuts. `onprogress` is told how far it is, from 0 to 1. */
export async function cutVideo(file: File, { start, end }: Trim, onprogress?: (done: number) => void, signal?: AbortSignal): Promise<File> {
	const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF, WEBM, MATROSKA] });
	try {
		const track = await input.getPrimaryVideoTrack();
		if (!track) throw new Error(UNABLE);
		const webm = file.type === 'video/webm';
		const key = await new EncodedPacketSink(track).getKeyPacket(start, { verifyKeyPackets: true });
		// The picture can begin right there, so all of it does.
		if (key && start - key.timestamp <= NEAR) start = key.timestamp;
		let video: ConversionVideoOptions = {};
		if (key && start > key.timestamp) {
			const had = (file.size * 8) / (await track.computeDuration());
			// A little more than it had, since every encoding loses something, within what the site takes.
			const bitrate = Math.round(Math.min(Math.max(had * 1.5, 1_500_000), (Math.max(MOST_BYTES, file.size) * 8) / (end - start)));
			const codec = webm ? 'vp9' : 'avc';
			const size = { width: await track.getDisplayWidth(), height: await track.getDisplayHeight(), bitrate };
			video = { bitrate, ...((await canEncodeVideo(codec, size)) ? { codec } : {}) };
		}
		const type = webm ? 'video/webm' : 'video/mp4', name = file.name.replace(/\.[a-z0-9]+$/i, '') + (webm ? '.webm' : '.mp4');
		const disk = file.size > IN_MEMORY ? await scratch(name) : undefined;
		const target = disk ? new StreamTarget(disk.writable, { chunked: true }) : new BufferTarget();
		const output = new Output({ format: webm ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: disk ? false : 'in-memory' }), target });
		const conversion = await Conversion.init({ input, output, tracks: 'primary', trim: { start, end }, video, copy: { boundaryPolicy: 'shrink', boundaryTolerance: PACKET }, showWarnings: false });
		// A track it would have to leave out is a video with no sound, or no picture.
		if (!conversion.isValid || conversion.discardedTracks.length) throw new Error(UNABLE);
		conversion.onProgress = (done) => onprogress?.(done);
		const stop = () => void conversion.cancel();
		signal?.addEventListener('abort', stop, { once: true });
		signal?.throwIfAborted();
		try { await conversion.execute(); }
		catch (cause) { throw cause instanceof ConversionCanceledError ? new DOMException('Stopped', 'AbortError') : new Error(UNABLE, { cause }); }
		finally { signal?.removeEventListener('abort', stop); }
		return new File([target instanceof BufferTarget ? target.buffer! : await disk!.handle.getFile()], name, { type });
	} finally { input.dispose(); }
}
