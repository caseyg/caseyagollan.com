import type { Attachment } from 'svelte/attachments';

/**
 * Empties the pictures and videos of what it is attached to once that has left the page. A phone keeps
 * them in memory until it next tidies up, which can be too late in a long list going by.
 */
export const letGo: Attachment<HTMLElement> = (node) => () => {
	const pictures = node.querySelectorAll('img');
	const players = node.querySelectorAll<HTMLMediaElement>('video, audio');
	if (!pictures.length && !players.length) return;
	setTimeout(() => {
		if (node.isConnected) return;
		for (const picture of pictures) {
			picture.removeAttribute('srcset');
			picture.removeAttribute('src');
		}
		for (const player of players) {
			player.pause();
			player.removeAttribute('src');
			player.replaceChildren();
			player.load();
		}
	});
};
