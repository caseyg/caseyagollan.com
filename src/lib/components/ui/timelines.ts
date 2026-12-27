import { mount, unmount } from 'svelte';

const ROOMS = '.timelens-room';

/**
 * Draws the Timelens timeline of each video in a part of a page, in the room the built page keeps
 * for it right after the video (`.timelens-room` in app.css, its files named by `data-timelens`).
 * The strip's code is fetched only where there is a video with a timeline.
 */
export function timelines(node: HTMLElement) {
	const drawn = new Map<HTMLElement, ReturnType<typeof mount>>();
	let gone = false;

	async function scan() {
		for (const [room, strip] of drawn) {
			if (node.contains(room)) continue;
			void unmount(strip);
			drawn.delete(room);
		}
		if (!node.querySelector(ROOMS)) return;
		const { default: Timelens } = await import('./Timelens.svelte');
		if (gone) return;
		for (const room of node.querySelectorAll<HTMLElement>(ROOMS)) {
			const video = room.previousElementSibling;
			const id = room.dataset.timelens;
			if (drawn.has(room) || !id || !(video instanceof HTMLVideoElement)) continue;
			drawn.set(room, mount(Timelens, { target: room, props: { id, video } }));
		}
	}

	void scan();
	const observer = new MutationObserver((records) => {
		if (records.some((record) => !(record.target as Element).closest?.(ROOMS))) void scan();
	});
	observer.observe(node, { childList: true, subtree: true });
	return () => {
		gone = true;
		observer.disconnect();
		for (const strip of drawn.values()) void unmount(strip);
		drawn.clear();
	};
}
