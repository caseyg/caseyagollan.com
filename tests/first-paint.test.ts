import { expect, test } from 'bun:test';
import { runInNewContext } from 'node:vm';

const script = await Bun.file(new URL('../src/lib/first-paint.js', import.meta.url)).text();

/** Runs the script with only what a page gives it, so a name from anywhere else throws. */
function run(stored: Record<string, string>, cookie = '') {
	const marks: string[] = [];
	const root = { setAttribute: (name: string) => marks.push(name) };
	runInNewContext(script, {
		document: { documentElement: root, cookie, addEventListener() {} },
		localStorage: { getItem: (key: string) => stored[key] ?? null },
		MutationObserver: class { observe() {} }
	});
	return marks;
}

test('marks a browser the owner signed in on, and nothing for a visitor', () => {
	expect(run({})).toEqual([]);
	expect(run({ 'owner-signed-in': '1' })).toEqual(['data-owner']);
	expect(run({}, 'a=b; owner-hint=1')).toEqual(['data-owner']);
	expect(run({ 'draft-hill-open': '1' })).toEqual(['data-hill-open']);
});

test('is written into the page from its text, which bundling leaves alone', async () => {
	const hooks = await Bun.file(new URL('../src/hooks.server.ts', import.meta.url)).text();
	expect(hooks).toContain("from '$lib/first-paint.js?raw'");
	expect(script).not.toContain('</script');
});
