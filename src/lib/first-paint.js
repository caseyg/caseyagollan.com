/**
 * Works out, before a page is first drawn, what its scripts would otherwise change a moment later.
 * Pages are prerendered for everyone, so they can't know the window or the browser they land in. This
 * marks the root element and CSS does the rest:
 *
 * - `data-owner`: the owner signed in on this browser, so owner-only controls keep their room
 *   (`.owner-room`) until the session is confirmed. It shows nothing private.
 * - `data-hill-open`: the drafts hill chart was left open here (`DraftHillLive`).
 * - `data-nav-crowded`, `data-bar-room`, `--corner-start`, `--corner-end`: whether the navigation fits
 *   beside the page's trail and what is left between them. `Corner` measures the same once it runs and
 *   keeps them current; the two must agree.
 *
 * `hooks.server.ts` writes this file's text into the head of `app.html`, after the stylesheets, so it can
 * use nothing outside itself. It is plain JavaScript read with `?raw`, never a function turned into a
 * string: the Worker's bundler rewrites functions to call a helper that pages don't have. The corners are
 * measured as soon as the browser has read them, since a long page is drawn before the end of it arrives.
 */
(() => {
	const root = document.documentElement;
	try {
		if (localStorage.getItem('owner-signed-in') === '1' || /(?:^|;\s*)owner-hint=1(?:;|$)/.test(document.cookie)) root.setAttribute('data-owner', '');
		if (localStorage.getItem('draft-hill-open') === '1') root.setAttribute('data-hill-open', '');
	} catch {
		// Without storage nothing is known about this browser.
	}
	const measure = () => {
		/** @type {HTMLElement | null} */
		const end = document.querySelector('.corner--end');
		/** @type {HTMLElement | null} */
		const start = document.querySelector('.corner--start');
		/** @type {(node: HTMLElement | null) => node is HTMLElement} */
		const pinned = (node) => !!node && getComputedStyle(node).position === 'fixed';
		if (!pinned(end)) return;
		const inset = parseFloat(getComputedStyle(end).top) || 0;
		let need = 0;
		if (pinned(start)) {
			start.style.maxWidth = 'none';
			let titles = 0;
			start.querySelectorAll('.segment > .text').forEach((title) => (titles += /** @type {HTMLElement} */ (title).offsetWidth));
			need = start.offsetWidth - titles + Math.min(titles, 96);
			start.style.maxWidth = '';
		}
		end.setAttribute('data-measure', '');
		const full = end.offsetWidth;
		end.removeAttribute('data-measure');
		if (need > 0 && full + need + 3 * inset > root.clientWidth) root.setAttribute('data-nav-crowded', '');
		root.style.setProperty('--corner-end', `${end.offsetWidth}px`);
		const taken = pinned(start) ? start.offsetWidth : 0;
		root.style.setProperty('--corner-start', `${taken}px`);
		if (root.clientWidth - taken - end.offsetWidth - 2 * inset >= 128) root.setAttribute('data-bar-room', '');
	};
	/** @param {Element | null} node */
	const whole = (node) => !!node && (document.readyState !== 'loading' || !!node.nextElementSibling || !!node.parentElement?.nextElementSibling);
	const reading = new MutationObserver(() => {
		if (!whole(document.querySelector('.corner--end')) || !whole(document.querySelector('.corner--start'))) return;
		reading.disconnect();
		measure();
	});
	reading.observe(root, { childList: true, subtree: true });
	// A page with one corner, or none, is known only at its end.
	document.addEventListener('DOMContentLoaded', () => {
		if (reading.takeRecords().length || !root.style.getPropertyValue('--corner-end')) measure();
		reading.disconnect();
	});
})();
