import { BlobSource, BufferTarget, Conversion, Input, MATROSKA, MP4, Mp4OutputFormat, Output, QTFF, WEBM, WebMOutputFormat } from 'mediabunny';
import { readSound, type Sound } from './video-trim';

/** Past this many seconds the sound is decoded more coarsely, so that hours of it fit in memory. */
const LONG = 1800;

/** The sound of a video on its own, as it was encoded, so that the picture needn't be read into memory. */
async function soundOnly(file: Blob) {
	const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF, WEBM, MATROSKA] });
	try {
		const track = await input.getPrimaryAudioTrack();
		if (!track) return undefined;
		const target = new BufferTarget(), format = file.type === 'video/webm' ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: 'in-memory' });
		const conversion = await Conversion.init({ input, output: new Output({ format, target }), tracks: 'primary', video: { discard: true }, copy: { mode: 'forced' }, showWarnings: false });
		await conversion.execute();
		return { bytes: target.buffer!, length: await track.computeDuration() };
	} finally { input.dispose(); }
}

/** The sound of a video file, for the trimmer. Undefined when it has none, or none this browser can read. */
export async function videoSound(file: Blob): Promise<Sound | undefined> {
	try {
		const found = await soundOnly(file);
		if (!found) return undefined;
		// Decoded at a low rate, a long video's sound takes a third of the memory.
		const sound = await new OfflineAudioContext(1, 1, found.length > LONG ? 8000 : 16000).decodeAudioData(found.bytes);
		const mixed = new Float32Array(sound.length);
		for (let channel = 0; channel < sound.numberOfChannels; channel++) {
			const samples = sound.getChannelData(channel);
			for (let at = 0; at < mixed.length; at++) mixed[at] += samples[at] / sound.numberOfChannels;
		}
		return readSound(mixed, sound.sampleRate);
	} catch { return undefined; }
}
