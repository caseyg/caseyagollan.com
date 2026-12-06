import { describe, expect, test } from 'bun:test';
import { addVisit, chatVisits, messageParts, stepsSummary, visitLabel, VISITS_MAX, VOICE_TOOL, type ChatAuthor, type ChatMessage, type ChatVisit } from '../src/lib/chat';
import { mergeByTime, voiceBrief, voiceMessages } from '../src/lib/voice-thread';

const casey: ChatAuthor = { id: 'web:https://caseyagollan.com/', name: 'Casey Gollan', via: 'owner' };

describe('a voice note as a chat', () => {
	const turn = { id: 'n-1', at: 2000, heard: 'Connect those two.', steps: [{ label: 'Drew 1 line' }, { label: 'Couldn’t take that down', failed: true }] };

	test('each turn is Casey’s message and a reply of steps', () => {
		const [said, reply] = voiceMessages(turn, casey);
		expect(said).toMatchObject({ id: 'v-n-1', role: 'user', content: 'Connect those two.', author: casey, createdAt: 2000 });
		expect(reply).toMatchObject({ id: 'r-v-n-1', role: 'assistant', content: '', status: 'done' });
		expect(reply.tools!.map((use) => [use.tool, use.label, use.status])).toEqual([[VOICE_TOOL, 'Drew 1 line', 'done'], [VOICE_TOOL, 'Couldn’t take that down', 'failed']]);
		// The reply is drawn as one group of steps and no text.
		expect(messageParts(reply).map((part) => part.type)).toEqual(['steps']);
		expect(voiceMessages({ ...turn, steps: [] }, casey)).toHaveLength(1);
	});

	test('voice notes are counted as such in a summary of steps', () => {
		expect(stepsSummary([{ tool: VOICE_TOOL, label: 'a', status: 'done' }, { tool: VOICE_TOOL, label: 'b', status: 'done' }])).toBe('Took 2 voice notes');
	});

	test('voice messages sit among the assistant’s by when they happened', () => {
		const message = (id: string, createdAt: number): ChatMessage => ({ id, role: 'user', content: id, status: 'done', createdAt });
		const merged = mergeByTime([message('a', 10), message('b', 40)], [message('v1', 20), message('v2', 21), message('v3', 50)]);
		expect(merged.map((one) => one.id)).toEqual(['a', 'v1', 'v2', 'b', 'v3']);
		expect(mergeByTime([], [message('v1', 1), message('v2', 1)]).map((one) => one.id)).toEqual(['v1', 'v2']);
	});

	test('the assistant is told what was said and done', () => {
		const brief = voiceBrief([{ id: 'n-1', at: 1, heard: 'calm tech', steps: [{ label: 'Wrote a note', wrote: 'Calm technology.' }] }, turn]);
		expect(brief).toContain('sandtable.place');
		expect(brief).toContain('“calm tech” → Wrote a note: “Calm technology.”');
		expect(brief).toContain('“Connect those two.” → Drew 1 line; Couldn’t take that down');
		expect(voiceBrief([])).toBe('');
		const many = Array.from({ length: 45 }, (_, n) => ({ id: `n-${n}`, at: n, heard: `passage ${n}`, steps: [] }));
		expect(voiceBrief(many)).toContain('the last 30 of 45 passages');
		expect(voiceBrief(many)).not.toContain('“passage 3”');
	});

});

describe('the pages a chat has been to', () => {
	test('a page comes to the front, keeps its title, and loses the site’s name', () => {
		let visits = addVisit([], { path: '/library/?x=1', title: 'Library - Casey Gollan' }, 1);
		visits = addVisit(visits, { path: '/2026/11/14/post/', title: 'A post - Casey Gollan' }, 2);
		visits = addVisit(visits, { path: '/library/', title: '' }, 3);
		expect(visits).toEqual([{ path: '/library/', title: 'Library', at: 3 }, { path: '/2026/11/14/post/', title: 'A post', at: 2 }]);
	});

	test('the chat’s own pages and other sites aren’t places', () => {
		expect(addVisit([], { path: '/chat/abcdefghij' })).toEqual([]);
		expect(addVisit([], { path: '/chat' })).toEqual([]);
		expect(addVisit([], { path: '//evil.example/' })).toEqual([]);
	});

	test('a full list forgets the oldest page', () => {
		let visits: ChatVisit[] = [];
		for (let n = 1; n <= VISITS_MAX + 3; n++) visits = addVisit(visits, { path: `/page/${n}/` }, n);
		expect(visits).toHaveLength(VISITS_MAX);
		expect(visits[0].path).toBe(`/page/${VISITS_MAX + 3}/`);
	});

	test('what was stored is cleaned on the way out, and tables an old chat was on are left out', () => {
		expect(chatVisits([{ path: '/a/', title: 'A', table: 'BAD ID', edited: 'yes', at: '7' }, { path: 'https://x.example/' }, { path: '/tables/calm', title: 'Calm - Tables', table: 'calm', edited: true, at: 3 }, null])).toEqual([{ path: '/a/', title: 'A', at: 7 }]);
		expect(chatVisits('nope')).toEqual([]);
	});

	test('labels', () => {
		expect(visitLabel({ path: '/library/', title: 'Library', at: 0 })).toBe('Library');
		expect(visitLabel({ path: '/2026/11/14/a-post/', at: 0 })).toBe('2026/11/14/a-post');
		expect(visitLabel({ path: '/', at: 0 })).toBe('Home');
	});
});
