import { describe, expect, test } from 'bun:test';
import { cleanAbout, DEFAULT_HOME_ABOUT, HOME_ABOUT_PATH, REPOSITORY_INTRO } from '../src/lib/home-about';
import { bioKey } from '../src/lib/home-insights';
import { aboutFile, parseAboutFile } from '../src/lib/home-about-file';
import { SITE_IDENTITY, fediverseHandle } from '../src/lib/identity';
import { commitHomeAbout, commitMessage } from '../src/lib/server/home-about';

const about = DEFAULT_HOME_ABOUT;

describe('the homepage sections and h-card', () => {
	test('the repository copy is valid and is what the site identity reads', () => {
		expect(about.currently).toContain('IBM');
		expect(about.exploring.startsWith('- **')).toBe(true);
		expect(SITE_IDENTITY.note).toBe(about.bio);
		expect(SITE_IDENTITY.profiles).toEqual(about.links);
		expect(fediverseHandle()).toBe('@caseyg@social.coop');
	});

	test('cleaning tidies the bio and links and refuses what can’t be shown', () => {
		const clean = cleanAbout({ ...about, bio: '  Writes \n software. ', links: [{ label: ' Are.na ', href: 'https://www.are.na/casey-gollan' }, { label: 'Again', href: 'https://www.are.na/casey-gollan' }] });
		expect(clean?.bio).toBe('Writes software.');
		expect(clean?.links).toEqual([{ label: 'Are.na', href: 'https://www.are.na/casey-gollan' }]);
		expect(cleanAbout({ ...about, currently: '  ' })).toBeNull();
		expect(cleanAbout({ ...about, bio: '' })).toBeNull();
		expect(cleanAbout({ ...about, links: [{ label: 'Bad', href: 'javascript:alert(1)' }] })).toBeNull();
		expect(cleanAbout({ ...about, links: [{ label: '', href: 'https://example.com/' }] })).toBeNull();
		expect(cleanAbout({ ...about, links: 'none' })).toBeNull();
	});

	test('the file in the content repository reads back as it was written', () => {
		const file = aboutFile(about);
		expect(file.startsWith('---\nbio: ')).toBe(true);
		expect(file).toContain('\n## About Casey\n\nCasey is');
		expect(file).toContain('\n## Currently\n\n');
		expect(file).toContain('\n## Exploring\n\n- **');
		expect(parseAboutFile(file)).toEqual(about);
		// A section can't hold the other's heading, so the file always splits in the same place.
		const tricky = cleanAbout({ ...about, currently: 'One.\n\n## Exploring\n\nTwo.' })!;
		expect(tricky.currently).toBe('One.\n\n### Exploring\n\nTwo.');
		expect(parseAboutFile(aboutFile(tricky))).toEqual(tricky);
		expect(parseAboutFile('no front matter')).toBeNull();
	});

	test('a copy from before the text beside the graph could be edited gets the repository’s', () => {
		const { intro, ...older } = about;
		expect(cleanAbout(older)?.intro).toBe(REPOSITORY_INTRO);
		expect(parseAboutFile(aboutFile(about).replace(/## About Casey\n\n[\s\S]*?\n\n(?=## Currently)/, ''))).toEqual({ ...about, intro: REPOSITORY_INTRO });
		expect(cleanAbout({ ...about, intro: ' One.\n\n\n\nTwo. ' })?.intro).toBe('One.\n\nTwo.');
		expect(cleanAbout({ ...about, intro: '' })).toBeNull();
		expect(cleanAbout({ ...about, intro: 'x'.repeat(1201) })).toBeNull();
	});

	test('bios that grew from an edited starting text are cached apart', () => {
		expect(bioKey(['b', 'a'], REPOSITORY_INTRO)).toBe('bio:a,b');
		const edited = bioKey(['b', 'a'], 'Casey writes software.');
		expect(edited).toMatch(/^bio:[a-z0-9]+:a,b$/);
		expect(bioKey(['a'], 'Another start.')).not.toBe(bioKey(['a'], 'Casey writes software.'));
	});

	test('a commit message names what changed', () => {
		expect(commitMessage(about, { ...about, intro: 'New.' })).toBe('Update the homepage\'s About Casey');
		expect(commitMessage(about, { ...about, currently: 'New.' })).toBe('Update the homepage\'s Currently');
		expect(commitMessage(about, { ...about, bio: 'New.', links: [] })).toBe('Update the homepage\'s bio and links');
		expect(commitMessage(about, about)).toBe('Update the homepage');
	});
});

describe('the homepage sections in the content repository', () => {
	const config = { owner: 'caseyg', repo: 'caseyagollan-content', branch: 'main', token: 'x' };
	const encode = (text: string) => Buffer.from(text, 'utf8').toString('base64');

	function github(start: string | null) {
		let content = start;
		const puts: { message: string; sha?: string }[] = [];
		const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
			if (!String(input).includes(`/contents/${HOME_ABOUT_PATH}`)) return new Response('nope', { status: 500 });
			if (init?.method === 'PUT') {
				const body = JSON.parse(String(init.body)) as { message: string; sha?: string; content: string };
				puts.push({ message: body.message, sha: body.sha });
				content = Buffer.from(body.content, 'base64').toString('utf8');
				return Response.json({ content: { sha: 'new' }, commit: { sha: 'c1' } });
			}
			if (content === null) return new Response('{}', { status: 404 });
			return Response.json({ type: 'file', path: HOME_ABOUT_PATH, sha: 'old', encoding: 'base64', content: encode(content) });
		}) as typeof fetch;
		return { fetcher, puts, read: () => content };
	}

	test('a save is committed, the first time and over an older copy', async () => {
		const fresh = github(null);
		expect(await commitHomeAbout(config, about, 'Update the homepage', fresh.fetcher)).toBe('committed');
		expect(parseAboutFile(fresh.read()!)).toEqual(about);
		expect(fresh.puts[0].sha).toBeUndefined();
		const older = github(aboutFile({ ...about, bio: 'Before.' }));
		expect(await commitHomeAbout(config, about, 'Update the homepage\'s bio', older.fetcher)).toBe('committed');
		expect(older.puts).toEqual([{ message: 'Update the homepage\'s bio', sha: 'old' }]);
	});

	test('the same words make no commit', async () => {
		const same = github(aboutFile(about));
		expect(await commitHomeAbout(config, about, 'Update the homepage', same.fetcher)).toBe('unchanged');
		expect(same.puts).toEqual([]);
	});
});

describe('the Mastodon profile', () => {
	test('is found by its address, whatever its label says', async () => {
		const { mastodonProfile, fediverseHandle } = await import('../src/lib/identity');
		const identity = { name: 'Casey', url: 'https://caseyagollan.com/', photo: '', note: '', profiles: [
			{ label: '🦋 Bluesky', href: 'https://bsky.app/profile/caseyagollan.com' },
			{ label: '🐘 Mastodon', href: 'https://social.coop/@caseyg' }
		] };
		expect(mastodonProfile(identity as never)).toEqual({ href: 'https://social.coop/@caseyg', origin: 'https://social.coop', host: 'social.coop', user: 'caseyg' });
		expect(fediverseHandle(identity as never)).toBe('@caseyg@social.coop');
	});
});
