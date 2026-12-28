import { flushSync } from 'svelte';
import { $getRoot, $isParagraphNode, SKIP_DOM_SELECTION_TAG, SKIP_SCROLL_INTO_VIEW_TAG, type LexicalEditor, type NodeKey } from 'lexical';
import type { Transformer } from '@lexical/markdown';
import { $replaceMarkdown } from '$lib/markdown-editor';
import { besideAlign } from '$lib/video-layout';
import { heldRooms, type Awaiting, type Held } from './awaited-pictures';
import { $isFigureNode } from './figure-node';

const SLIDE = { duration: 260, easing: 'cubic-bezier(0.2, 0, 0, 1)' };

/**
 * What comes into the editor from elsewhere (another device, or the job that turns a video into a
 * post), put in without a jump: what is being read stays where it is on the screen, what has to
 * move slides, and a picture on its way has its room held. Words are there, whole, as soon as they come.
 */
export class Arrivals {
	private held: Held = new Map();
	private awaiting: Awaiting | undefined;
	private readonly slides = new WeakMap<Element, Animation>();

	constructor(private readonly editor: LexicalEditor) {}

	/** Shows Markdown that changed elsewhere. */
	replace(markdown: string, transformers: Transformer[]) {
		// Writing in a picture's caption or alt text is its own place, not the text's.
		const root = this.editor.getRootElement(), focused = !!root && document.activeElement === root;
		let added: NodeKey[] = [];
		this.steadily(() => {
			this.editor.update(() => { added = $replaceMarkdown(markdown, transformers, focused); }, {
				discrete: true, tag: ['live', SKIP_SCROLL_INTO_VIEW_TAG, ...(focused ? [] : [SKIP_DOM_SELECTION_TAG])]
			});
			if (this.awaiting?.writing) {
				// Each paragraph of the transcript gets a picture, so its room comes with it.
				this.editor.read(() => { for (const node of $getRoot().getChildren()) if (added.includes(node.getKey()) && $isParagraphNode(node) && !node.isEmpty()) this.held.set(node.getKey(), null); });
			}
			this.holdRooms();
		});
	}

	/** Which pictures are on their way; nothing once there are none. */
	expect(awaiting: Awaiting | undefined) {
		this.awaiting = awaiting;
		if (!awaiting && !this.held.size) return;
		this.steadily(() => this.holdRooms());
	}

	/** The paragraph whose room the picture of a moment goes in. */
	roomOf(at: number): HTMLElement | undefined {
		const key = [...this.held].find(([, moment]) => moment === at)?.[0];
		return key ? this.editor.getElementByKey(key) ?? undefined : undefined;
	}

	private holdRooms() {
		const blocks = this.editor.read(() => $getRoot().getChildren().map(node => ({ key: node.getKey(), text: node.getTextContent(), figure: $isFigureNode(node) ? node.toMarkdown() : undefined })));
		const next = heldRooms(blocks, this.awaiting, this.held);
		for (const key of new Set([...this.held.keys(), ...next.keys()])) {
			const element = this.editor.getElementByKey(key), shape = this.awaiting?.shape;
			// With nothing said the room is under the last picture, whichever way the words are set.
			const beside = next.has(key) && !!this.awaiting?.beside && !blocks.find(block => block.key === key)?.figure;
			element?.classList.toggle('awaits-picture', next.has(key));
			element?.classList.toggle('beside', beside);
			element?.classList.toggle('narrow', beside && besideAlign(shape) === 'narrow');
			if (next.has(key) && shape) element?.style.setProperty('--awaited-shape', `${shape.width} / ${shape.height}`);
			else element?.style.removeProperty('--awaited-shape');
		}
		this.held = next;
	}

	/** Where a block is on the screen: for a paragraph with its picture's room beside or above its words, where the words are. */
	private boxOf(element: Element): DOMRect {
		if (this.awaiting?.beside && element.matches('p') && element.textContent) {
			const words = document.createRange();
			words.selectNodeContents(element);
			return words.getBoundingClientRect();
		}
		return element.getBoundingClientRect();
	}

	/** Makes a change to the page's blocks with what is on the screen kept still, and the rest sliding to where it goes. */
	private steadily(change: () => void) {
		const root = this.editor.getRootElement();
		if (!root) { change(); return; }
		const page = document.documentElement, height = window.innerHeight;
		const top = root.closest('.markdown-editor')?.querySelector('.toolbar')?.getBoundingClientRect().bottom ?? 0;
		const before = new Map([...root.children].map(element => [element, this.boxOf(element)]));
		const caret = document.activeElement === root ? window.getSelection()?.anchorNode : null;
		const seen = [...before].filter(([, box]) => box.bottom > Math.max(0, top) && box.top < height).map(([element]) => element);
		const reading = [...seen.filter(element => caret && element.contains(caret)), ...seen];
		// The browser's own way of keeping its place, where it has one, would be counted twice.
		page.style.overflowAnchor = 'none';
		change();
		flushSync();
		for (const element of root.children) this.slides.get(element)?.cancel();
		const still = reading.find(element => element.isConnected);
		if (still) {
			const moved = this.boxOf(still).top - before.get(still)!.top;
			if (Math.abs(moved) >= 1) window.scrollBy({ top: moved, behavior: 'instant' });
		}
		requestAnimationFrame(() => requestAnimationFrame(() => page.style.removeProperty('overflow-anchor')));
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const shown = (box: DOMRect | undefined) => !!box && box.bottom > 0 && box.top < height;
		for (const [element, box] of [...root.children].map(element => [element, this.boxOf(element)] as const)) {
			const was = before.get(element);
			if (!shown(box) && !shown(was)) continue;
			const by = was ? was.top - box.top : 0;
			if (was && Math.abs(by) < 1) continue;
			const slide = element.animate(was ? [{ transform: `translateY(${by}px)` }, { transform: 'none' }] : [{ opacity: 0 }, { opacity: 1 }], SLIDE);
			this.slides.set(element, slide);
		}
	}
}
