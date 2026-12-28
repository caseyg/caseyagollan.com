/** The name the words not written out yet are drawn under (`::highlight(unwritten)` in `MarkdownEditor`). */
const NAME = 'unwritten';
/** Seconds in which everything waiting is written out, and the fewest characters a second. */
const WITHIN = 5;
const SLOWEST = 90;

/**
 * Writes new paragraphs out a few words at a time. The words are in the page, and take their room,
 * from the start; only how they are drawn changes, so nothing moves, a screen reader has them at
 * once, and what the draft says is never a part of a sentence. Browsers without custom highlights,
 * and people who ask for less motion, get the words whole.
 */
export class WordReveal {
	private waiting: { block: HTMLElement; texts: Text[] }[] = [];
	/** Characters of the first paragraph already written out. */
	private written = 0;
	private speed = SLOWEST;
	private highlight: Highlight | undefined;
	private frame = 0;
	private last = 0;

	write(blocks: HTMLElement[]) {
		if (!blocks.length || !globalThis.CSS?.highlights || typeof Highlight === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		for (const block of blocks) {
			const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT), texts: Text[] = [];
			while (walker.nextNode()) texts.push(walker.currentNode as Text);
			if (texts.length) this.waiting.push({ block, texts });
		}
		this.speed = Math.max(SLOWEST, (this.waiting.reduce((sum, { texts }) => sum + texts.reduce((size, text) => size + text.length, 0), 0) - this.written) / WITHIN);
		if (!this.highlight) {
			this.highlight = new Highlight();
			CSS.highlights.set(NAME, this.highlight);
			this.last = performance.now();
			// Someone who goes to a paragraph to write in it gets it whole.
			document.addEventListener('pointerdown', this.reach);
			document.addEventListener('beforeinput', this.reach);
		}
		cancelAnimationFrame(this.frame);
		this.draw();
	}

	stop() {
		cancelAnimationFrame(this.frame);
		this.waiting = [];
		this.written = 0;
		if (this.highlight && CSS.highlights.get(NAME) === this.highlight) CSS.highlights.delete(NAME);
		this.highlight = undefined;
		document.removeEventListener('pointerdown', this.reach);
		document.removeEventListener('beforeinput', this.reach);
	}

	private reach = (event: Event) => {
		const node = event.type === 'beforeinput' ? window.getSelection()?.anchorNode : event.target as Node | null;
		if (node && this.waiting.some(({ block }) => block.contains(node))) this.stop();
	};

	private step = (now: number) => {
		this.written += (this.speed * Math.min(now - this.last, 100)) / 1000;
		this.last = now;
		this.draw();
	};

	private draw() {
		const highlight = this.highlight;
		if (!highlight) return;
		highlight.clear();
		while (this.waiting.length) {
			const { block, texts } = this.waiting[0];
			const size = texts.reduce((sum, text) => sum + text.length, 0);
			if (block.isConnected && this.written < size) break;
			this.written = Math.max(0, this.written - size);
			this.waiting.shift();
		}
		if (!this.waiting.length) { this.stop(); return; }
		for (const [index, { block, texts }] of this.waiting.entries()) {
			if (!block.isConnected || !texts.every(text => text.isConnected)) continue;
			let node = texts[0], offset = 0;
			if (!index) {
				let left = Math.floor(this.written);
				for (node of texts) { if (left < node.length) break; left -= node.length; }
				// Whole words: the one being reached is drawn with those before it.
				const space = node.data.indexOf(' ', left);
				offset = left && (space < 0 ? node.length : space);
			}
			const range = new Range(), end = texts[texts.length - 1];
			range.setStart(node, offset);
			range.setEnd(end, end.length);
			highlight.add(range);
		}
		this.frame = requestAnimationFrame(this.step);
	}
}
