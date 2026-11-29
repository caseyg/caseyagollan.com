import { VOICE_TOOL, type ChatAuthor, type ChatMessage, type ChatSelectionItem, type ChatThreadSummary, type ChatViewer, type ChatVisit } from '$lib/chat';

/** Sample people and messages for the Chat stories. */
const at = Date.UTC(2026, 10, 18, 15, 0);
export const ana: ChatAuthor = { id: 'mastodon:ana@social.coop', name: 'Ana', url: 'https://social.coop/@ana', via: 'mastodon' };
export const jo: ChatAuthor = { id: 'web:https://jo.example/', name: 'jo.example', url: 'https://jo.example/', via: 'indieauth' };
export const casey: ChatAuthor = { id: 'web:https://caseyagollan.com/', name: 'Casey Gollan', url: 'https://caseyagollan.com/', photo: '/author-avatar.webp', via: 'owner' };
export const visitor: ChatViewer = { ...ana, owner: false };
export const owner: ChatViewer = { ...casey, owner: true };

export const question: ChatMessage = { id: 'm1', role: 'user', author: ana, content: 'What has Casey written about **Micropub**?', status: 'done', createdAt: at };
const searchResponse = JSON.stringify({ total: 2, results: [{ url: 'https://caseyagollan.com/2026/11/14/micropub-threads/', title: 'Syndication threads over Micropub', type: 'article', date: '2026-11-14', text: 'A post can carry its social copy as a reply chain, and the endpoint advertises it in q=config.' }, { url: 'https://caseyagollan.com/wiki/indieweb', title: 'IndieWeb', type: 'wiki' }] });
const opening = 'I’ll look through the site.';
/** Steps part-way through: a line of text, two steps, then the answer. `at` is where in `content` each step happened. */
export const answer: ChatMessage = {
	id: 'm2', role: 'assistant', model: 'glm-flash-green', status: 'done', createdAt: at + 20_000,
	tools: [
		{ tool: 'search_site', label: 'Searched the site for “micropub”', status: 'done', at: opening.length, request: [{ name: 'Query', value: 'micropub' }, { name: 'Limit', value: '8' }], response: searchResponse, links: [{ url: 'https://caseyagollan.com/2026/11/14/micropub-threads/', title: 'Syndication threads over Micropub' }, { url: 'https://caseyagollan.com/wiki/indieweb', title: 'IndieWeb' }] },
		{ tool: 'fetch_page', label: 'Read caseyagollan.com/2026/11/14/micropub-threads/', status: 'done', at: opening.length, request: [{ name: 'Url', value: 'https://caseyagollan.com/2026/11/14/micropub-threads/' }], response: '# Syndication threads over Micropub\nURL: https://caseyagollan.com/2026/11/14/micropub-threads/\n\nA post can carry its social copy as a reply chain, and the endpoint advertises it in `q=config`.', links: [{ url: 'https://caseyagollan.com/2026/11/14/micropub-threads/', title: 'Syndication threads over Micropub' }] }
	],
	content: `${opening}\n\nCasey wrote up [syndication threads over Micropub](https://caseyagollan.com/2026/11/14/micropub-threads/): a post can carry its social copy as a reply chain, and the endpoint advertises it in \`q=config\`.\n\n- One value per post in \`syndication-thread\`\n- Photos per post in \`syndication-photo-post\``
};
export const followUp: ChatMessage = { id: 'm3', role: 'user', author: jo, content: 'Is there a spec diff somewhere?', status: 'done', createdAt: at + 60_000 };
export const streaming: ChatMessage = {
	id: 'm4', role: 'assistant', model: 'glm-flash-green', status: 'streaming', createdAt: at + 65_000,
	tools: [{ tool: 'search_site', label: 'Searched the site for “syndication thread spec”', status: 'done', at: 0, request: [{ name: 'Query', value: 'syndication thread spec' }], response: searchResponse }],
	content: 'There is: the proposal sits next to the code, with a **diff against'
};
/** A step under way after some text: the line says what it is doing. */
export const working: ChatMessage = {
	id: 'm7', role: 'assistant', model: 'glm-flash-green', status: 'streaming', createdAt: at + 65_000,
	tools: [
		{ tool: 'search_site', label: 'Searched the site for “syndication thread spec”', status: 'done', at: 26, request: [{ name: 'Query', value: 'syndication thread spec' }], response: searchResponse },
		{ tool: 'fetch_page', label: 'Read caseyagollan.com/docs/proposals', status: 'running', at: 26, request: [{ name: 'Url', value: 'https://caseyagollan.com/docs/proposals' }] }
	],
	content: 'Let me find the proposal.'
};
export const failed: ChatMessage = { id: 'm5', role: 'assistant', model: 'glm-flash-green', status: 'failed', createdAt: at + 90_000, content: '*The answer stopped: inference.coop answered 503.*' };
export const draft: ChatMessage = {
	id: 'm6', role: 'assistant', model: 'glm-flash-green', status: 'done', createdAt: at + 120_000,
	tools: [{ tool: 'micropub_create_post', label: 'Saved a draft', status: 'done' }],
	content: 'Saved it as a draft note. It’s in your drafts; nothing is published.'
};
export const conversation: ChatMessage[] = [question, answer, followUp, streaming];

/** Where a chat has been: a table it changed, a post it was written from, a table it only read. */
export const visits: ChatVisit[] = [
	{ path: '/tables/calm-technology', title: 'Calm technology - Tables', table: 'calm-technology', edited: true, at: at - 3600_000 * 2 },
	{ path: '/2026/11/14/micropub-threads/', title: 'Syndication threads over Micropub', at: at - 3600_000 * 3 },
	{ path: '/tables/weekly-posts', title: 'Weekly posts - Tables', table: 'weekly-posts', at: at - 3600_000 * 4 }
];

export const threads: ChatThreadSummary[] = [
	{ id: 'a1b2c3d4e5', title: 'What has Casey written about Micropub?', createdAt: at, updatedAt: at + 65_000, messageCount: 4, startedBy: ana, participants: [jo, ana] },
	{ id: 'p6q7r8s9t0', title: 'Calm technology are.na canvas', createdAt: at - 3600_000 * 3, updatedAt: at - 3600_000 * 2, messageCount: 8, startedBy: casey, participants: [casey], visits },
	{ id: 'v0i1c2e3n4', title: 'Ambient displays and glanceable things', createdAt: at - 3600_000 * 6, updatedAt: at - 3600_000 * 5, messageCount: 6, startedBy: casey, participants: [casey], voice: true, visits: visits.slice(0, 1) },
	{ id: 'u1v2w3x4y5', title: 'Weekly posts clustered into a table', createdAt: at - 86400_000, updatedAt: at - 86400_000, messageCount: 6, startedBy: casey, participants: [casey] },
	{ id: 'f6g7h8i9j0', title: 'Books in the library about cooperatives', createdAt: at - 86400_000 * 3, updatedAt: at - 86400_000 * 2, messageCount: 12, startedBy: jo, participants: [casey, jo] },
	{ id: 'k1l2m3n4o5', title: 'A very long question that someone asked about the library graph, how it loads, and why the selected book holds still while the rest settle', createdAt: at - 86400_000 * 40, updatedAt: at - 86400_000 * 40, messageCount: 2, startedBy: ana, participants: [ana] }
];

/** A table's chat: Casey asks, the assistant changes the table and shows a page. */
export const tableAsk: ChatMessage = { id: 't1', role: 'user', author: casey, content: 'Add my posts about cooperatives and set them out in a grid', status: 'done', createdAt: at + 200_000 };
export const tableAnswer: ChatMessage = {
	id: 't2', role: 'assistant', model: 'glm-flash-green', status: 'done', createdAt: at + 215_000,
	tools: [
		{ tool: 'table_read', label: 'Read the table', status: 'done', response: JSON.stringify({ name: 'Cooperatives', items: [] }) },
		{ tool: 'table_add', label: 'Added 3 notes and results for “cooperatives”', status: 'done', request: [{ name: 'Items', value: '[{"note":"Worker co-ops"},{"note":"Platform co-ops"},{"note":"Housing co-ops"},{"search":"cooperatives"}]' }, { name: 'Layout', value: 'grid' }], response: JSON.stringify({ added: [{ id: 'n1', box: [0, 0, 200, 200] }, { id: 'n2', box: [220, 0, 200, 200] }], overlaps: 0 }) },
		{ tool: 'table_pull', label: 'Context pull: pictures and quotes from 2 blocks', status: 'failed', request: [{ name: 'Blocks', value: '["b1","b2"]' }], error: 'Casey’s table page didn’t answer in time.' },
		{ tool: 'table_arrange', label: 'Arranged the table in a grid', status: 'done', request: [{ name: 'Layout', value: 'grid' }, { name: 'Columns', value: '3' }] },
		{ tool: 'table_look', label: 'Looked at the table', status: 'done', picture: { src: 'table-look.jpg', alt: 'What the assistant saw of the table, each item numbered' } },
		{ tool: 'show_page', label: 'Showed Platform cooperativism', status: 'done', peek: { url: 'https://caseyagollan.com/wiki/platform-cooperativism', title: 'Platform cooperativism', excerpt: 'Notes on worker- and user-owned platforms, and the reading list that goes with them.' } }
	],
	content: 'Added six posts and set everything out in a three-column grid. The wiki page above has the reading list they come from.'
};
export const tableConversation: ChatMessage[] = [tableAsk, tableAnswer];

/** What Casey has selected on the table: sent with the message, shown above the composer and on the message. */
export const selection: ChatSelectionItem[] = [
	{ id: 'b1', type: 'post', title: 'Writing again' },
	{ id: 'b2', type: 'book', title: 'The Dispossessed' },
	{ id: 'n1', type: 'note', title: 'Why the site' }
];
export const selectionAsk: ChatMessage = { id: 't3', role: 'user', author: casey, content: 'Frame these as Reading', status: 'done', createdAt: at + 260_000, selection: { count: 3, items: selection } };
export const selectionAnswer: ChatMessage = {
	id: 't4', role: 'assistant', model: 'glm-flash-green', status: 'done', createdAt: at + 265_000,
	content: 'Done: the three are in a frame named **Reading**.',
	tools: [{ tool: 'table_group', label: 'Framed the selected items as “Reading”', status: 'done' }]
};
export const selectionConversation: ChatMessage[] = [selectionAsk, selectionAnswer];

/** A voice note kept as a chat: each thing said, answered by what was made of it. */
export const voiceNote: ChatMessage[] = [
	{ id: 'v-n-1', role: 'user', author: casey, content: 'Calm technology should inform without demanding attention.', status: 'done', createdAt: at + 300_000 },
	{ id: 'r-v-n-1', role: 'assistant', status: 'done', createdAt: at + 300_001, content: '', tools: [{ tool: VOICE_TOOL, label: 'Wrote a note', status: 'done', at: 0, response: 'Calm technology should inform without demanding attention.' }] },
	{ id: 'v-n-2', role: 'user', author: casey, content: 'um the ambient orb thing and the dangling string those are the classic examples', status: 'done', createdAt: at + 320_000 },
	{ id: 'r-v-n-2', role: 'assistant', status: 'done', createdAt: at + 320_001, content: '', tools: [{ tool: VOICE_TOOL, label: 'Wrote 2 notes', status: 'done', at: 0, response: 'Classic examples: the Ambient Orb' }] },
	{ id: 'v-n-3', role: 'user', author: casey, content: 'Connect those two with an arrow.', status: 'done', createdAt: at + 340_000 },
	{ id: 'r-v-n-3', role: 'assistant', status: 'done', createdAt: at + 340_001, content: '', tools: [{ tool: VOICE_TOOL, label: 'Drew 1 arrow', status: 'done', at: 0 }] }
];
