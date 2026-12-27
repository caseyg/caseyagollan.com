// Where each tile of a wall goes, worked out from the tiles' shapes alone, so a wall of thousands is laid out without drawing any of them.

export interface Wall {
	columns: number;
	/** Width of a column. */
	column: number;
	gap: number;
	/** Each tile's column, top and height. Tops never go down from one tile to the next. */
	lanes: Uint16Array;
	tops: Float64Array;
	heights: Float64Array;
	/** The lowest edge of any tile so far, which never goes down either. */
	ends: Float64Array;
	height: number;
}

export interface WallOptions {
	width: number;
	/** Narrowest a column may be; as many fit as the width allows. */
	min: number;
	gap: number;
	/** Least height of a tile. */
	least?: number;
}

/** Sets tiles in columns of equal width, each in the column that is shortest so far. `shapes` are heights over widths. */
export function layOut(shapes: ArrayLike<number>, { width, min, gap, least = 0 }: WallOptions): Wall {
	const columns = Math.max(1, Math.floor((width + gap) / (min + gap)));
	const column = (width - gap * (columns - 1)) / columns;
	const count = shapes.length;
	const lanes = new Uint16Array(count);
	const tops = new Float64Array(count);
	const heights = new Float64Array(count);
	const ends = new Float64Array(count);
	const next = new Float64Array(columns);
	let end = 0;
	for (let i = 0; i < count; i++) {
		let lane = 0;
		for (let j = 1; j < columns; j++) if (next[j] < next[lane]) lane = j;
		const height = Math.max(least, column * shapes[i]);
		lanes[i] = lane;
		tops[i] = next[lane];
		heights[i] = height;
		next[lane] += height + gap;
		end = Math.max(end, tops[i] + height);
		ends[i] = end;
	}
	return { columns, column, gap, lanes, tops, heights, ends, height: end };
}

/** The first place in a list that never goes down where the value is at least `value`; the length if there is none. */
export function firstAtLeast(sorted: ArrayLike<number>, value: number): number {
	let low = 0;
	let high = sorted.length;
	while (low < high) {
		const middle = (low + high) >> 1;
		if (sorted[middle] >= value) high = middle;
		else low = middle + 1;
	}
	return low;
}

/** The tiles, from one up to another, that hold everything between two heights of the wall. */
export const between = (wall: Wall, from: number, to: number): [number, number] => [firstAtLeast(wall.ends, from), firstAtLeast(wall.tops, to)];

/**
 * A place among parts of a page that lie one under another, as a number: 2.5 is halfway through the
 * third. `starts` is where each begins, and `end` where the last one does.
 */
export function placeAt(starts: number[], end: number, y: number): number {
	if (!starts.length) return 0;
	const i = Math.max(0, Math.min(starts.length, firstAtLeast(starts, y + 0.5)) - 1);
	const next = starts[i + 1] ?? end;
	return i + (next > starts[i] ? Math.max(0, Math.min(1, (y - starts[i]) / (next - starts[i]))) : 0);
}

/** Where on the page a place is: the other way round from `placeAt`. */
export function heightAt(starts: number[], end: number, place: number): number {
	if (!starts.length) return 0;
	const i = Math.max(0, Math.min(starts.length - 1, Math.floor(place)));
	return starts[i] + ((starts[i + 1] ?? end) - starts[i]) * Math.max(0, Math.min(1, place - i));
}
