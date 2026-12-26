import { describe, expect, test } from 'bun:test';
import * as Automerge from '@automerge/automerge';
import { distinctVersions, historyShown, historyValue, sittings, versionLabel, type PostVersion } from '../src/lib/post-history';
import { contentHistory, contentPath, fileDraftHistory, hubDraftHistory } from '../src/lib/server/post-history';
import { entryFromFields, fieldsFromProperties } from '../src/lib/server/publishing/composer';
import { fieldsFromForm } from '../src/lib/composer-kinds';
import type { DraftDoc } from '../src/lib/server/publishing/drafts-hub';

const version = (id: string, at: string, content: string, title?: string): PostVersion => ({ id, at, content, ...(title ? { title } : {}) });

describe('whether a post shows its history', () => {
	test('articles do unless told not to, other posts only when told to', () => {
		expect(historyShown('article', {})).toBe(true);
		expect(historyShown('article', { 'version-history': [false] })).toBe(false);
		expect(historyShown('article', { 'version-history': ['false'] })).toBe(false);
		expect(historyShown('note', {})).toBe(false);
		expect(historyShown('note', { 'version-history': [true] })).toBe(true);
		expect(historyShown('note', { 'version-history': 'true' })).toBe(true);
	});

	test('only a choice other than the default is kept', () => {
		expect(historyValue('article', true)).toBeUndefined();
		expect(historyValue('article', false)).toBe('false');
		expect(historyValue('note', true)).toBe('true');
		expect(historyValue('note', false)).toBeUndefined();
	});

	test('the composer sends it and keeps it only when it says something', () => {
		const zone = 'America/New_York';
		const form = (choice: string) => fieldsFromForm(new URLSearchParams({ name: 'A title', content: 'Words', 'version-history': choice }));
		expect(entryFromFields('article', form('true'), zone).properties['version-history']).toBeUndefined();
		expect(entryFromFields('article', form('false'), zone).properties['version-history']).toEqual(['false']);
		expect(entryFromFields('note', form('true'), zone).properties['version-history']).toEqual(['true']);
		expect(fieldsFromProperties('article', { content: ['Words'], 'version-history': [false] })['version-history']).toBe('false');
	});
});

describe('versions', () => {
	test('one reading the same as the one before is dropped, oldest first', () => {
		const kept = distinctVersions([
			version('c', '2026-12-03T00:00:00Z', 'Two'),
			version('a', '2026-12-01T00:00:00Z', 'One'),
			version('b', '2026-12-02T00:00:00Z', 'One'),
			version('d', '2026-12-04T00:00:00Z', 'Two', 'Titled')
		]);
		expect(kept.map(item => item.id)).toEqual(['a', 'c', 'd']);
	});

	test('a pause in writing starts a new sitting, named by the heads at its end', () => {
		const result = sittings([
			{ hash: 'a', time: 100, deps: [] },
			{ hash: 'b', time: 160, deps: ['a'] },
			{ hash: 'c', time: 1000, deps: ['b'] },
			{ hash: 'd', time: 1001, deps: ['b'] },
			{ hash: 'e', time: 0, deps: ['c', 'd'] }
		]);
		expect(result).toEqual([{ heads: ['b'], time: 160 }, { heads: ['e'], time: 1001 }]);
	});

	test('a time is told in words', () => {
		expect(versionLabel('2026-12-06T19:32:00Z', 'America/New_York')).toBe('6 Dec 2026, 14:32');
	});

	test('only a content file can be asked for', () => {
		expect(contentPath('articles/2026-12-06-slug.md')).toBe('articles/2026-12-06-slug.md');
		expect(contentPath('../secrets.md')).toBeUndefined();
		expect(contentPath('pages/home/text.md')).toBeUndefined();
		expect(contentPath('unknown/2026-12-06-slug.md')).toBeUndefined();
		expect(contentPath('articles/.hidden.md')).toBeUndefined();
	});
});

/** GitHub's commits and contents for one file renamed once, as the API answers them. */
function fakeGitHub(files: Record<string, Record<string, string>>, commits: Record<string, { sha: string; date: string }[]>, renames: Record<string, { filename: string; previous: string }>) {
	const asked: string[] = [];
	const fetcher = (async (input: string | URL | Request) => {
		const url = new URL(String(input));
		asked.push(url.pathname + url.search);
		const listing = url.pathname.endsWith('/commits');
		if (listing) {
			const path = url.searchParams.get('path')!;
			const from = url.searchParams.get('sha')!;
			const all = commits[path] ?? [];
			const start = all.findIndex(commit => commit.sha === from);
			return Response.json(all.slice(Math.max(0, start)).map(commit => ({ sha: commit.sha, commit: { committer: { date: commit.date } } })));
		}
		const detail = url.pathname.match(/\/commits\/(\w+)$/);
		if (detail) {
			const rename = renames[detail[1]];
			return Response.json({ files: rename ? [{ filename: rename.filename, status: 'renamed', previous_filename: rename.previous }] : [] });
		}
		const content = url.pathname.match(/\/contents\/(.+)$/);
		const text = content ? files[url.searchParams.get('ref')!]?.[decodeURIComponent(content[1])] : undefined;
		return text === undefined ? new Response('', { status: 404 }) : new Response(text);
	}) as typeof fetch;
	return { fetcher, asked };
}

const article = (title: string, body: string, extra = '') => `---\ntitle: ${title}\ndate: 2026-12-01T10:00:00-05:00\n${extra}---\n${body}\n`;

describe('a published post’s versions', () => {
	const repository = { owner: 'caseyg', repo: 'caseyagollan-content', branch: 'main' };
	const NEW = 'articles/2026-12-01-new-name.md', OLD = 'articles/2026-12-01-old-name.md';
	const github = () => fakeGitHub({
		s4: { [NEW]: article('New name', 'Final words.') },
		s3: { [NEW]: article('New name', 'Final words.', 'syndication: https://example.com/1\n') },
		s2: { [OLD]: article('Old name', 'Second draft.') },
		s1: { [OLD]: article('Old name', 'First draft.', 'post-status: draft\n') }
	}, {
		[NEW]: [{ sha: 's4', date: '2026-12-04T00:00:00Z' }, { sha: 's3', date: '2026-12-03T00:00:00Z' }],
		[OLD]: [{ sha: 's2', date: '2026-12-02T00:00:00Z' }, { sha: 's1', date: '2026-12-01T00:00:00Z' }]
	}, { s3: { filename: NEW, previous: OLD } });

	test('visitors get the public versions, followed through a rename', async () => {
		const { fetcher } = github();
		const history = await contentHistory(repository, NEW, fetcher);
		expect(history.shown).toBe(true);
		expect(history.versions.map(item => [item.id, item.title, item.content.trim()])).toEqual([
			['s2', 'Old name', 'Second draft.'],
			['s3', 'New name', 'Final words.']
		]);
	});

	test('the owner gets the draft versions too', async () => {
		const { fetcher } = github();
		const history = await contentHistory(repository, NEW, fetcher, true);
		expect(history.versions.map(item => item.id)).toEqual(['s1', 's2', 's3']);
	});

	test('a post that keeps its history to itself gives visitors nothing', async () => {
		const { fetcher } = fakeGitHub({ s1: { [NEW]: article('Quiet', 'Words.', 'version-history: false\n') } }, { [NEW]: [{ sha: 's1', date: '2026-12-01T00:00:00Z' }] }, {});
		expect(await contentHistory(repository, NEW, fetcher)).toEqual({ shown: false, versions: [] });
		expect((await contentHistory(repository, NEW, fetcher, true)).versions).toHaveLength(1);
	});

	test('a draft in the drafts repository has its commits as versions', async () => {
		const file = '2026-12-01-a-draft-abcd1234.md';
		const draft = (body: string) => `---\ntype: article\ntitle: A draft\n---\n\n${body}\n`;
		const { fetcher } = fakeGitHub({ d2: { [`drafts/${file}`]: draft('More.') }, d1: { [`drafts/${file}`]: draft('Less.') } },
			{ [`drafts/${file}`]: [{ sha: 'd2', date: '2026-12-02T00:00:00Z' }, { sha: 'd1', date: '2026-12-01T00:00:00Z' }] }, {});
		const versions = await fileDraftHistory({ ...repository, repo: 'caseyagollan-drafts' }, file, fetcher);
		expect(versions.map(item => [item.title, item.content.trim()])).toEqual([['A draft', 'Less.'], ['A draft', 'More.']]);
	});
});

describe('a drafts hub draft’s versions', () => {
	test('each sitting of writing is one version', () => {
		const id = '0B1C2D3E-0000-4000-8000-000000000000';
		let doc = Automerge.change(Automerge.init<DraftDoc>(), { time: 1000 }, draft => {
			draft.id = new Automerge.ImmutableString(id);
			draft.type = new Automerge.ImmutableString('article');
			draft.title = 'Hello';
			draft.body = 'First';
		});
		doc = Automerge.change(doc, { time: 1060 }, draft => { Automerge.updateText(draft, ['body'], 'First words'); });
		doc = Automerge.change(doc, { time: 5000 }, draft => { Automerge.updateText(draft, ['body'], 'First words, then more'); });
		doc = Automerge.change(doc, { time: 5030 }, draft => { Automerge.updateText(draft, ['title'], 'Hello again'); });
		const versions = hubDraftHistory(Automerge.save(doc), id);
		expect(versions.map(item => [item.title, item.content.trim(), item.at])).toEqual([
			['Hello', 'First words', new Date(1060_000).toISOString()],
			['Hello again', 'First words, then more', new Date(5030_000).toISOString()]
		]);
	});
});
