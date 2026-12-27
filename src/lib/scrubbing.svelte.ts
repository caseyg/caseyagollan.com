import { heightAt, placeAt } from './masonry';

interface Page {
	/** Where the page is scrolled to, in the same measure as the starts it is given. */
	at: () => number;
	go: (y: number) => void;
	/** Shows what is at a place without taking the page there; `go` follows once the scrub rests. */
	glide?: (y: number) => void;
	/** The page has begun to go by too fast to see. */
	onrush?: () => void;
	/** The page has slowed down enough to see what is on it. */
	onsettle?: () => void;
}

/** Ties a `DateScrubber` to the scroll of a long list drawn only near the window. Call `follow` once mounted. */
export class Scrubbing {
	/** Where the scroll is at the start of each month, and at the end of the last. */
	starts = $state.raw<number[]>([]);
	end = $state(0);
	place = $state(0);
	held = $state(false);
	/** Going by too fast to see, when nothing new is worth fetching or drawing in full. */
	rushing = $state(false);
	/** Where the scrubber last put the page. The place it was given stands until the page is scrolled some other way: the last months can't reach the top of the window. */
	#put: number | undefined;
	#going = 0;
	#ending = 0;
	#y = 0;
	#settled: ReturnType<typeof setTimeout> | undefined;
	#page: Page;

	constructor(page: Page) {
		this.#page = page;
	}

	layout(starts: number[], end: number) {
		this.starts = starts;
		this.end = end;
		if (this.#put !== undefined) {
			this.#put = this.#page.at();
			// Drawn, the last rows can turn out taller than they were guessed to be, and the end further on.
			if (this.place >= starts.length && !this.rushing) this.#ending ||= requestAnimationFrame(() => {
				this.#ending = 0;
				if (this.#put !== undefined) this.#go(this.end);
			});
		} else if (!this.held) this.place = placeAt(starts, end, this.#page.at());
	}

	scrub = (to: number) => {
		this.place = to;
		// Once a frame, however fast the drag.
		this.#going ||= requestAnimationFrame(() => {
			this.#going = 0;
			const y = heightAt(this.starts, this.end, this.place);
			if (!this.#page.glide) {
				this.#moved(y);
				this.#go(y);
				return;
			}
			this.rushing = true;
			this.#page.glide(y);
			clearTimeout(this.#settled);
			this.#settled = setTimeout(() => {
				// What went by may have changed where the place is.
				this.#go(heightAt(this.starts, this.end, this.place));
				this.rushing = false;
				this.#page.onsettle?.();
			}, 120);
		});
	};

	#go(y: number) {
		this.#y = y;
		this.#page.go(y);
		this.#put = this.#page.at();
	}

	#moved(now: number) {
		if (!this.rushing && Math.abs(now - this.#y) > innerHeight * 0.75) {
			this.#page.onrush?.();
			this.rushing = true;
		}
		this.#y = now;
		if (!this.rushing) return;
		clearTimeout(this.#settled);
		this.#settled = setTimeout(() => {
			this.rushing = false;
			this.#page.onsettle?.();
			// A finger on the scrubber slows down many times on its way; only where it rests is worth drawing.
		}, this.held ? 120 : 90);
	}

	follow(): () => void {
		this.#y = this.#page.at();
		const onscroll = () => {
			const now = this.#page.at();
			this.#moved(now);
			if (this.held || (this.#put !== undefined && Math.abs(now - this.#put) <= 1)) return;
			this.#put = undefined;
			this.place = placeAt(this.starts, this.end, now);
		};
		// Before the list hears of the scroll, so it knows whether to draw what comes by in full.
		const early = { passive: true, capture: true };
		addEventListener('scroll', onscroll, early);
		return () => {
			removeEventListener('scroll', onscroll, early);
			clearTimeout(this.#settled);
			cancelAnimationFrame(this.#going);
			cancelAnimationFrame(this.#ending);
		};
	}
}
