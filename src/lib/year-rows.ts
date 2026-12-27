// A long list dated by the day, as rows under a heading per year, for `ScrubbedList`.

export interface YearRow {
	/** A heading for the year; a row without one holds an item, or parts the list. */
	year?: string;
	/** The item in the row, or the first one after a heading or a parting. */
	item: number;
	/** The day the list is parted at here. */
	parts?: string;
}

export interface YearRows {
	rows: YearRow[];
	sizes: number[];
	heads: number[];
	months: [month: string, row: number][];
}

export interface RowSizes {
	/** Height of a heading, and of the row that parts the list, in pixels, about. */
	head: number;
	part?: number;
	item: (index: number) => number;
}

/** `dates` are the items' days, newest first; one with no date goes under no heading of its own. `days`, newest first, part the list: each stands before the first item dated earlier. */
export function yearRows(dates: readonly string[], sizes: RowSizes, days: readonly string[] = []): YearRows {
	const list: YearRows = { rows: [], sizes: [], heads: [], months: [] };
	let head = -1;
	let parted = 0;
	const add = (row: YearRow, size: number) => {
		list.rows.push(row);
		list.sizes.push(size);
		list.heads.push(head);
	};
	dates.forEach((date, item) => {
		// Before the heading, where a year's first item is the first one past the parting.
		while (date && date < days[parted]) add({ item, parts: days[parted++] }, sizes.part ?? 0);
		const year = date.slice(0, 4);
		if (year && year !== (item ? dates[item - 1].slice(0, 4) : '')) {
			head = list.rows.length;
			add({ year, item }, sizes.head);
		}
		const month = date.slice(0, 7);
		if (month.length === 7 && list.months.at(-1)?.[0] !== month) list.months.push([month, list.rows.at(-1)?.year ? list.rows.length - 1 : list.rows.length]);
		add({ item }, sizes.item(item));
	});
	return list;
}
