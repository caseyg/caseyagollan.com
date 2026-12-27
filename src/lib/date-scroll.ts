/** Where a month begins in a list of days sorted newest first: the first day in it, or before it if it has none. */
export function firstAtOrBefore(days: string[], month: string): number {
	let low = 0;
	let high = days.length;
	while (low < high) {
		const middle = (low + high) >> 1;
		if (days[middle].slice(0, 7) <= month) high = middle;
		else low = middle + 1;
	}
	return low;
}
