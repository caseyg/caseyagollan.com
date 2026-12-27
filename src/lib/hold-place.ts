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
}

/** How near the line counts as still resting on it. */
const RESTING = 4;
/** How long a smooth scroll may take before it is taken to have ended, where `scrollend` isn't sent. */
const SETTLE = 700;

/**
 * Holds one of a container's places (elements matching `places`, each with an id) at a line `line()`
 * pixels from the top of the window.
 */
export function placeHolder(container: () => HTMLElement | undefined, places: string, line: () => number): PlaceHolder {
	let held: string | undefined;
	let order: string[] = [];
	let settling = 0;
	const all = () => [...(container()?.querySelectorAll<HTMLElement>(places) ?? [])].filter((one) => one.id);
	const top = (id: string) => document.getElementById(id)?.getBoundingClientRect().top;
	const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

	return {
		async through(change) {
			const now = all();
			const resting = held !== undefined && top(held) !== undefined && Math.abs(top(held)! - line()) <= RESTING;
			// A place is kept while it rests on the line or is on its way there; once the reader has
			// scrolled off it, the one nearest the line now is taken up.
			if (!held || !(resting || Date.now() < settling)) {
				order = now.map((one) => one.id);
				held = nearestPlace(now.map((one) => ({ id: one.id, top: one.getBoundingClientRect().top })), line());
			}
			if (!held) return change();
			const before = top(held);
			await change();
			const here = standIn(order, (id) => !!document.getElementById(id), held);
			if (here === undefined) return;
			const after = top(here);
			if (after === undefined) return;
			// First undo what the change did to where the place sits, at once and unseen…
			if (here === held && before !== undefined && Math.abs(after - before) >= 1) window.scrollBy({ top: after - before, behavior: 'instant' });
			// …then bring it to the line, if it is not there already.
			const off = top(here)! - line();
			if (Math.abs(off) < 1) return;
			settling = Date.now() + SETTLE;
			window.scrollBy({ top: off, behavior: reduced() ? 'instant' : 'smooth' });
		}
	};
}
