import { browser } from '$app/environment';
import { tagOption, tagOptions, type TagsMenuEntry } from '$lib/tags-menu';
import type { MenuOption } from '$lib/components/ui';

/**
 * Every tag, from one shared file. A copy in each tag's page made a thousand pages of a thousand
 * tags, and one new post rewrote them all.
 */
let entries = $state.raw<TagsMenuEntry[] | undefined>();
let requested = false;

function load() {
	if (!browser || requested) return;
	requested = true;
	fetch('/tags/menu.json')
		.then((response) => (response.ok ? (response.json() as Promise<TagsMenuEntry[]>) : undefined))
		.then((data) => (entries = data))
		.catch(() => {})
		.finally(() => {
			// Not read this time: the next tag page tries again.
			if (!entries) requested = false;
		});
}

/** The menu for a tag's page: the tag alone until the list has loaded, so the trail has its arrow from the first moment. */
export function tagsMenuFor(name: string): MenuOption[] {
	load();
	return entries ? tagOptions(entries, name) : [tagOption(name)];
}
