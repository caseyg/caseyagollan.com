/** The width a tick's words are given under a chart, with air: a year in the charts' small type. */
export const TICK_ROOM = 38;
/** The width assumed before the chart has been measured (a built page): a phone's. */
export const UNMEASURED = 320;

/**
 * The ticks there is room for under a chart `width` pixels wide: every one, or every second, third…
 * counted back from the last, so the newest is always named and the rest stay evenly apart.
 */
export function ticksThatFit<T>(ticks: T[], width: number, room = TICK_ROOM): T[] {
	const every = Math.max(1, Math.ceil((ticks.length * room) / Math.max(1, width || UNMEASURED)));
	return ticks.filter((_, at) => (ticks.length - 1 - at) % every === 0);
}
