/**
 * Phone screen recordings arrive as QuickTime (.mov) files that keep their index (`moov`) after the
 * video itself, so a browser has to fetch the end of the file before it can start playing. The video
 * and sound inside are already what an MP4 holds (HEVC or H.264, AAC), so they are kept exactly as
 * they are: the file is repackaged as an MP4 with its index first, and nothing is re-encoded.
 *
 * Only boxes are moved. The new file is built from slices of the original, so a large recording is
 * never read into memory whole: only its index is.
 */

interface Box { type: string; start: number; size: number; header: number }

const DROPPED = new Set(['wide', 'free', 'skip']);
const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'edts', 'dinf', 'mvex', 'moof', 'traf']);

async function bytes(blob: Blob, start: number, end: number): Promise<Uint8Array> {
	return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

const typeAt = (view: DataView, at: number) => String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));

/** The boxes at the top of the file. Undefined when the file isn't one this can read. */
async function topBoxes(file: Blob): Promise<Box[] | undefined> {
	const boxes: Box[] = [];
	let at = 0;
	while (at < file.size) {
		if (file.size - at < 8) return undefined;
		const head = await bytes(file, at, Math.min(at + 16, file.size));
		const view = new DataView(head.buffer);
		let size = view.getUint32(0), header = 8;
		const type = typeAt(view, 4);
		if (size === 1) {
			if (head.length < 16) return undefined;
			size = Number(view.getBigUint64(8));
			header = 16;
		} else if (size === 0) size = file.size - at;
		if (size < header || at + size > file.size || !/^[\x20-\x7e]{4}$/.test(type)) return undefined;
		boxes.push({ type, start: at, size, header });
		at += size;
	}
	return boxes;
}

/** Moves every chunk offset in the index with `move`, in place. Throws when an index can't be read. */
function moveChunkOffsets(moov: Uint8Array, move: (offset: number) => number) {
	const view = new DataView(moov.buffer, moov.byteOffset, moov.byteLength);
	const walk = (start: number, end: number) => {
		let at = start;
		while (at + 8 <= end) {
			let size = view.getUint32(at), header = 8;
			const type = typeAt(view, at + 4);
			if (size === 1) { size = Number(view.getBigUint64(at + 8)); header = 16; }
			else if (size === 0) size = end - at;
			if (size < header || at + size > end) throw new Error('Unreadable video index');
			if (CONTAINERS.has(type)) walk(at + header, at + size);
			else if (type === 'stco' || type === 'co64') {
				const count = view.getUint32(at + header + 4);
				const wide = type === 'co64';
				const first = at + header + 8;
				if (first + count * (wide ? 8 : 4) > at + size) throw new Error('Unreadable video index');
				for (let index = 0; index < count; index++) {
					const place = first + index * (wide ? 8 : 4);
					const next = move(wide ? Number(view.getBigUint64(place)) : view.getUint32(place));
					if (wide) view.setBigUint64(place, BigInt(next));
					else if (next > 0xffffffff) throw new Error('Video too large to repackage');
					else view.setUint32(place, next);
				}
			}
			at += size;
		}
	};
	walk(8, moov.length);
}

/** An MP4 file-type box: ISO base media, readable by every browser that plays MP4. */
function mp4Type(): Uint8Array {
	const brands = ['isom', 'iso2', 'mp41', 'mp42'];
	const box = new Uint8Array(16 + brands.length * 4);
	const view = new DataView(box.buffer);
	view.setUint32(0, box.length);
	const write = (at: number, text: string) => [...text].forEach((char, index) => view.setUint8(at + index, char.charCodeAt(0)));
	write(4, 'ftyp');
	write(8, 'isom');
	view.setUint32(12, 0x200);
	brands.forEach((brand, index) => write(16 + index * 4, brand));
	return box;
}

const mp4Name = (name: string) => (/\.[a-z0-9]+$/i.test(name) ? name.replace(/\.[a-z0-9]+$/i, '.mp4') : `${name}.mp4`);

/**
 * A QuickTime or MP4 video as an MP4 that can start playing at once, with the same video and sound.
 * The file comes back unchanged when it already is one, or when it can't be read as one.
 */
export async function webVideo(file: File): Promise<File> {
	if (file.type !== 'video/quicktime' && file.type !== 'video/mp4') return file;
	try {
		const boxes = await topBoxes(file);
		const type = boxes?.[0]?.type === 'ftyp' ? boxes[0] : undefined;
		const moovs = boxes?.filter(box => box.type === 'moov') ?? [];
		if (!boxes || !type || moovs.length !== 1 || boxes.some(box => box.type === 'moof')) return file;
		const moovBox = moovs[0];
		const quicktime = file.type === 'video/quicktime' || /^qt {2}/.test(new TextDecoder().decode(await bytes(file, type.start + 8, type.start + 12)));
		const indexFirst = boxes.findIndex(box => box.type === 'moov') < boxes.findIndex(box => box.type === 'mdat');
		if (!quicktime && indexFirst) return file;

		const fileType = quicktime ? mp4Type() : await bytes(file, type.start, type.start + type.size);
		const moov = await bytes(file, moovBox.start, moovBox.start + moovBox.size);
		const rest = boxes.filter(box => box !== type && box !== moovBox && !DROPPED.has(box.type));
		// Where each kept box lands: file type, then index, then the rest in their order.
		let at = fileType.length + moov.length;
		const placed = rest.map(box => { const to = at; at += box.size; return { box, to }; });
		moveChunkOffsets(moov, offset => {
			const home = placed.find(({ box }) => offset >= box.start && offset < box.start + box.size);
			if (!home) throw new Error('Chunk outside the file');
			return offset - home.box.start + home.to;
		});
		const parts: BlobPart[] = [fileType as BlobPart, moov as BlobPart, ...rest.map(box => file.slice(box.start, box.start + box.size))];
		return new File(parts, mp4Name(file.name), { type: 'video/mp4', lastModified: file.lastModified });
	} catch {
		return file;
	}
}
