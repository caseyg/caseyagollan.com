/**
 * A finger held still, for menus a right-click opens: iOS sends no `contextmenu` event for a hold.
 * Use as an attachment or action on the element; `held` gets the point in the viewport.
 */
const HOLD = 500;
const SLOP = 8;

export function onHold(element: HTMLElement, held: (point: { x: number; y: number }) => void): { destroy: () => void } {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let from: { id: number; x: number; y: number } | undefined;
	const end = () => { clearTimeout(timer); timer = undefined; from = undefined; };
	/** The click a lifted finger sends after a hold would count as a press outside the menu and close it. */
	const swallowClick = () => {
		const stop = (event: Event) => { event.stopPropagation(); event.preventDefault(); done(); };
		const done = () => { window.removeEventListener('click', stop, true); window.removeEventListener('pointerdown', done, true); };
		window.addEventListener('click', stop, true);
		window.addEventListener('pointerdown', done, true);
	};
	const down = (event: PointerEvent) => {
		end();
		if (event.pointerType === 'mouse' || !event.isPrimary) return;
		const point = { x: event.clientX, y: event.clientY };
		from = { id: event.pointerId, ...point };
		timer = setTimeout(() => { end(); swallowClick(); held(point); }, HOLD);
	};
	const move = (event: PointerEvent) => {
		if (from && (event.pointerId !== from.id || Math.hypot(event.clientX - from.x, event.clientY - from.y) > SLOP)) end();
	};
	element.addEventListener('pointerdown', down);
	element.addEventListener('pointermove', move);
	element.addEventListener('pointerup', end);
	element.addEventListener('pointercancel', end);
	element.addEventListener('pointerleave', end);
	return {
		destroy() {
			end();
			element.removeEventListener('pointerdown', down);
			element.removeEventListener('pointermove', move);
			element.removeEventListener('pointerup', end);
			element.removeEventListener('pointercancel', end);
			element.removeEventListener('pointerleave', end);
		}
	};
}
