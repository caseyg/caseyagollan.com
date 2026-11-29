/**
 * How /account is organized: four groups, each named for the part of the site it sets up.
 * Posting is where posts go out, Saves is what comes in from elsewhere, Chat is what the chat
 * can use, and Security is how the owner and apps sign in. A new setting joins the group it
 * serves; a new group needs a part of the site none of these covers.
 */
export const ACCOUNT_SECTIONS = [
	{ value: 'posting', label: 'Posting' },
	{ value: 'saves', label: 'Saves' },
	{ value: 'chat', label: 'Chat' },
	{ value: 'security', label: 'Security' }
] as const;

export type AccountSection = (typeof ACCOUNT_SECTIONS)[number]['value'];

/**
 * Addresses inside a group, and the group each opens: where sign-in callbacks and links from
 * elsewhere land. The names of the groups before this arrangement (`tools`, `connections`) stay
 * here so old links still open something sensible.
 */
const ANCHORS: Record<string, AccountSection> = {
	format: 'posting', bluesky: 'posting', mastodon: 'posting', sending: 'posting', newsletter: 'posting', connections: 'posting', tools: 'posting',
	sources: 'saves', pictures: 'saves',
	skills: 'chat', 'connections-chat': 'chat',
	passkeys: 'security', tokens: 'security', session: 'security'
};
/** A sign-in callback's query parameter, and the block that reports on it. */
const CALLBACKS: Record<string, string> = { bluesky: 'bluesky', mastodon: 'mastodon', mcp: 'connections-chat' };

const isSection = (value: string): value is AccountSection => ACCOUNT_SECTIONS.some((section) => section.value === value);

/** The group an address opens, and the block inside it to bring into view, if it names one. */
export function accountPlace(url: URL): { section?: AccountSection; anchor?: string } {
	const hash = url.hash.slice(1);
	if (isSection(hash)) return { section: hash };
	if (ANCHORS[hash]) return { section: ANCHORS[hash], anchor: hash };
	const callback = Object.keys(CALLBACKS).find((name) => url.searchParams.has(name));
	return callback ? { section: ANCHORS[CALLBACKS[callback]], anchor: CALLBACKS[callback] } : {};
}
