import { parseMoment } from './video-post';

/**
 * Has links to a moment in a video (`….mp4#t=83`) play it there in the player already on the page.
 * Without this, or with no player for it, the link opens the video at that moment by itself.
 */
export function videoMoments(node: HTMLElement) {
	const press = (event: MouseEvent) => {
		if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		const link = (event.target as Element | null)?.closest?.('a[href*="#t="]') as HTMLAnchorElement | null;
		const moment = link && parseMoment(link.href);
		if (!moment) return;
		const player = [...node.querySelectorAll('video')].find((video) => [video.src, ...[...video.querySelectorAll('source')].map((source) => source.src)].some((src) => src.split('#')[0] === moment.video));
		if (!player) return;
		event.preventDefault();
		player.currentTime = moment.seconds;
		player.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
		player.focus({ preventScroll: true });
		// A browser that won't play it yet leaves it at the moment, with its controls.
		void player.play().catch(() => {});
	};
	node.addEventListener('click', press);
	return () => node.removeEventListener('click', press);
}
