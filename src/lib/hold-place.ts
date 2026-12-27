// Holding a reader's place while what is on the page changes under them. Scrubbing between years on
// /posts/stats/ redraws every section at a new height; left alone, the page jumps about. Instead the
// heading nearest the top is brought to rest at one line and kept there, whatever its section and
// those above it now measure. Browsers differ on whether they hold a scroll position themselves
// (Safari doesn't), so nothing here leaves it to them: the container sets `overflow-anchor: none`.

/** The place to hold: of these, the one whose top is nearest the line. */
export function nearestPlace(tops: { id: string; top: number }[], line: number): string | undefined {
	let best: { id: string; top: number } | undefined;
	for (const one of tops) if (!best || Math.abs(one.top - line) < Math.abs(best.top - line)) best = one;
	return best?.id;
}

/**
 * Where to rest when the place held is gone from the page (a year with no pictures has no Pictures):
 * the nearest place before it, in the order they were, that is still there; else the first there.
 */
export function standIn(order: string[], present: (id: string) => boolean, held: string): string | undefined {
	if (present(held)) return held;
	const at = order.indexOf(held);
	for (let before = at - 1; before >= 0; before--) if (present(order[before])) return order[before];
	return order.find(present);
}

export interface PlaceHolder {
	/**
	 * Call around a change to the page: `change` makes it and resolves once it is drawn. The place
	 * held comes to rest at the line, smoothly, and stays there through this change and the next.
	 */
	through(change: () => Promise<void>): Promise<void>;
	/** Lets go of the place and of anything set on the page to hold it. Call when the container goes. */
	release(): void;
}

/** How long one of this module's own scrolls may go on being reported: a smooth one, then an instant one. */
const SMOOTH = 900;
const INSTANT = 150;

/**
 * How tall the container must be for the place to reach the line: a year with little in it can leave
 * less page under the place than a window's worth, and the page would stop short of the line.
 */
export function roomNeeded(placeTop: number, containerTop: number, windowHeight: number, line: number): number {
	return Math.ceil(placeTop - containerTop + windowHeight - line);
}

/**
 * Holds one of a container's places (elements matching `places`, each with an id) at a line `line()`
 * pixels from the top of the window. A place is held until the reader scrolls the page themselves;
 * the next change then takes up whichever place is nearest the line.
 */
export function placeHolder(container: () => HTMLElement | undefined, places: string, line: () => number): PlaceHolder {
	let held: string | undefined;
	let order: string[] = [];
	/** The place last brought to the line: the one held, or its stand-in. */
	let shown: string | undefined;
	/** Until when a scroll is this module's own doing. */
	let ours = 0;
	/** The reader has scrolled since the place was taken up. */
	let moved = false;
	let listening = false;
	const all = () => [...(container()?.querySelectorAll<HTMLElement>(places) ?? [])].filter((one) => one.id);
	const top = (id: string) => document.getElementById(id)?.getBoundingClientRect().top;
	const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const scrolled = () => {
		if (Date.now() > ours) moved = true;
	};
	const scroll = (by: number, smooth: boolean) => {
		ours = Math.max(ours, Date.now() + (smooth ? SMOOTH : INSTANT));
		window.scrollBy({ top: by, behavior: smooth ? 'smooth' : 'instant' });
	};
	/** Gives the container the height the place needs to reach the line, and no more than that. */
	const makeRoom = (id: string) => {
		const box = container();
		const at = top(id);
		if (!box || at === undefined) return;
		box.style.minHeight = '';
		const needed = roomNeeded(at, box.getBoundingClientRect().top, window.innerHeight, line());
		if (box.getBoundingClientRect().height < needed) box.style.minHeight = `${needed}px`;
	};

	return {
		async through(change) {
			if (!listening) {
				listening = true;
				window.addEventListener('scroll', scrolled, { passive: true });
			}
			if (!held || moved) {
				const now = all();
				order = now.map((one) => one.id);
				held = nearestPlace(now.map((one) => ({ id: one.id, top: one.getBoundingClientRect().top })), line());
				moved = false;
				shown = undefined;
			}
			if (!held) return change();
			// Where the heading the reader is looking at sits now: the place held, or the one standing in for it.
			const before = top(shown ?? held);
			await change();
			const here = standIn(order, (id) => !!document.getElementById(id), held);
			if (here === undefined) return;
			makeRoom(here);
			const after = top(here);
			if (after === undefined) return;
			shown = here;
			// First put the heading where the last one sat, at once and unseen: the change's doing is undone, and a
			// stand-in (or the place coming back) takes the very spot of the heading it replaces…
			if (before !== undefined && Math.abs(after - before) >= 1) scroll(after - before, false);
			// …then bring it to the line, if it is not there already.
			const off = top(here)! - line();
			if (Math.abs(off) >= 1) scroll(off, !reduced());
		},
		release() {
			if (listening) window.removeEventListener('scroll', scrolled);
			listening = false;
			held = shown = undefined;
			const box = container();
			if (box) box.style.minHeight = '';
		}
	};
}
