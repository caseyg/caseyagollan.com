import type { MenuOption } from './components/ui';

/** One tag in the shared list behind every tag page's menu (`/tags/menu.json`). */
export interface TagsMenuEntry {
	name: string;
	count: number;
	series?: boolean;
	/** Left out of the menu, except on its own page. */
	hidden?: boolean;
}

export const tagOption = (name: string): MenuOption => ({ value: name, label: `#${name}`, href: `/tags/${name.toLowerCase()}/` });

/** The menu on one tag's page: every tag but the hidden, and the page's own tag even so. */
export function tagOptions(entries: TagsMenuEntry[], current: string): MenuOption[] {
	const grouped = entries.some((entry) => entry.series);
	return entries
		.filter((entry) => !entry.hidden || entry.name.toLowerCase() === current.toLowerCase())
		.map((entry) => ({ ...tagOption(entry.name), count: entry.count, ...(grouped ? { group: entry.series ? 'Series' : 'Tags' } : {}) }));
}
