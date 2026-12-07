/** A tag as written: no leading #, no spaces at the ends. */
export function cleanTag(text: string): string {
	return text.trim().replace(/^#+/, '').trim();
}

/** Tags from comma-separated text, each once (case aside), in the order written. */
export function parseTags(text: string): string[] {
	return addTags([], text.split(','));
}

/** `tags` with `added` put on the end: cleaned, written as a known tag is when only case differs, never twice. */
export function addTags(tags: string[], added: string[], known: string[] = []): string[] {
	const next = [...tags];
	const seen = new Set(next.map((tag) => tag.toLowerCase()));
	const spelled = new Map(known.map((tag) => [tag.toLowerCase(), tag]));
	for (const raw of added) {
		const tag = cleanTag(raw);
		const key = tag.toLowerCase();
		if (!tag || seen.has(key)) continue;
		seen.add(key);
		next.push(spelled.get(key) ?? tag);
	}
	return next;
}

/** Known tags matching `query` that aren't chosen yet: the one it names first, then those starting with it, then those containing it, each in the order given (most used first). */
export function suggestTags(known: string[], chosen: string[], query: string, limit = 8): string[] {
	const taken = new Set(chosen.map((tag) => tag.toLowerCase()));
	const wanted = cleanTag(query).toLowerCase();
	const open = known.filter((tag) => !taken.has(tag.toLowerCase()));
	if (!wanted) return open.slice(0, limit);
	const exact = open.filter((tag) => tag.toLowerCase() === wanted);
	const starts = open.filter((tag) => tag.toLowerCase() !== wanted && tag.toLowerCase().startsWith(wanted));
	const within = open.filter((tag) => !tag.toLowerCase().startsWith(wanted) && tag.toLowerCase().includes(wanted));
	return [...exact, ...starts, ...within].slice(0, limit);
}
