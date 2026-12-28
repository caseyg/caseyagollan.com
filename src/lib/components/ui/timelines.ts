import { mount, unmount } from 'svelte';
import { EmbedPlayer } from '$lib/embed-player';

const ROOMS = '.timelens-room';

/**
 * Draws the Timelens timeline of each video in a part of a page, in the room the built page keeps
 * for it right after the video or the YouTube or Vimeo player (`.timelens-room` in app.css, its files named by `data-timelens`).
 * The strip's code is fetched only where there is a video with a timeline.
 */
export function timelines(node: HTMLElement) {
	const drawn = new Map<HTMLElement, { strip: ReturnType<typeof mount>; player?: EmbedPlayer }>();
	let gone = false;

	async function scan() {
		for (const [room, { strip, player }] of drawn) {
			if (node.contains(room)) continue;
			void unmount(strip);
			player?.close();
			drawn.delete(room);
		}
		if (!node.querySelector(ROOMS)) return;
		const { default: Timelens } = await import('./Timelens.svelte');
		if (gone) return;
		for (const room of node.querySelectorAll<HTMLElement>(ROOMS)) {
			const before = room.previousElementSibling;
			const id = room.dataset.timelens;
			if (drawn.has(room) || !id || !before) continue;
			const frame = before instanceof HTMLIFrameElement ? before : before.querySelector('iframe');
			const player = frame ? EmbedPlayer.of(frame) : undefined;
			const video = before instanceof HTMLVideoElement ? before : player;
			if (video) drawn.set(room, { strip: mount(Timelens, { target: room, props: { id, video } }), player });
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
		for (const { strip, player } of drawn.values()) {
			void unmount(strip);
			player?.close();
		}
		drawn.clear();
	};
}
