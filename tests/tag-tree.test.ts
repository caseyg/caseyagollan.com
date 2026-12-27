import { describe, expect, test } from 'bun:test';
import { addTag, arrangeTags, cleanTagChange, editTag, cleanTagSteps, cleanTagTree, nestTags, sameTags, takenNames, takeSteps, withStep, removeTag, renameTag, setTagHidden, subtreeTag, tagAncestors, tagChildren, tagDescendants, tagSpeller, tagSummary, treeToSave, usesFor, withEveryTag, type TagTree } from '../src/lib/tag-tree';
import { parseTagTreeFile, tagTreeFile } from '../src/lib/tag-tree-file';
import { renamedTagPath } from '../src/lib/server/tag-redirect';
import { tagUses } from '../src/lib/server/tag-tree';

const tree: TagTree = cleanTagTree({
	tags: [
		{ name: 'IndieWeb', depth: 0, description: 'My corner of the web.' },
		{ name: 'Micropub', depth: 1, description: '' },
		{ name: 'Bridgy', depth: 2, description: '' },
		{ name: 'Webmention', depth: 1, description: 'Replies that come back.' },
		{ name: 'Teaching', depth: 0, description: '' }
	],
	hidden: ['Teaching'],
	renamed: { 'micro-pub': 'Micropub' }
});

describe('tag tree', () => {
	test('cleans depths, duplicates and names', () => {
		const clean = cleanTagTree({ tags: [{ name: '#a', depth: 3 }, { name: 'A', depth: 0 }, { name: 'b,c', depth: 4 }, { name: '' }], hidden: ['#A'], renamed: { a: 'a', old: 'b c' } });
		expect(clean.tags).toEqual([{ name: 'a', depth: 0, description: '' }, { name: 'b c', depth: 1, description: '' }]);
		expect(clean.hidden).toEqual(['a']);
		expect(clean.renamed).toEqual({ old: 'b c' });
	});

	test('finds parents, children and descendants', () => {
		expect(tagAncestors(tree, 'bridgy').map((tag) => tag.name)).toEqual(['IndieWeb', 'Micropub']);
		expect(tagChildren(tree, 'indieweb').map((tag) => tag.name)).toEqual(['Micropub', 'Webmention']);
		expect(tagDescendants(tree, 'indieweb').map((tag) => tag.name)).toEqual(['Micropub', 'Bridgy', 'Webmention']);
	});

	test('knows a tag chosen with every tag under it', () => {
		expect(subtreeTag(tree, ['bridgy', 'indieweb', 'micropub', 'webmention'])).toBe('indieweb');
		expect(subtreeTag(tree, ['bridgy', 'micropub'])).toBe('micropub');
		expect(subtreeTag(tree, ['indieweb', 'micropub'])).toBeUndefined();
	});

	test('spells tags as the tree does, following renames', () => {
		const spell = tagSpeller(tree);
		expect(spell('indieweb')).toBe('IndieWeb');
		expect(spell('Micro-Pub')).toBe('Micropub');
		expect(spell('other')).toBe('other');
	});

	test('renames, remembering the old name', () => {
		const next = renameTag(tree, 'Micropub', 'Micropub API');
		expect(next.tags[1].name).toBe('Micropub API');
		expect(next.renamed).toEqual({ micropub: 'Micropub API', 'micro-pub': 'Micropub API' });
		expect(renameTag(next, 'Micropub API', 'Micropub').renamed).toEqual({ 'micro-pub': 'Micropub', 'micropub api': 'Micropub' });
		expect(renameTag(tree, 'indieweb', 'INDIEWEB').tags[0].name).toBe('INDIEWEB');
	});

	test('merges into a tag that exists, children and description going along', () => {
		const next = renameTag(tree, 'Micropub', 'Webmention');
		expect(next.tags.map((tag) => `${tag.depth}${tag.name}`)).toEqual(['0IndieWeb', '1Webmention', '2Bridgy', '0Teaching']);
		expect(next.renamed.micropub).toBe('Webmention');
		expect(next.tags[1].description).toBe('Replies that come back.');
	});

	test('adds, removes, hides, arranges', () => {
		expect(addTag(tree, 'New').tags[0]).toEqual({ name: 'New', depth: 0, description: '' });
		expect(addTag(tree, 'indieweb')).toBe(tree);
		expect(removeTag(tree, 'micropub').tags.map((tag) => `${tag.depth}${tag.name}`)).toEqual(['0IndieWeb', '1Bridgy', '1Webmention', '0Teaching']);
		expect(setTagHidden(tree, 'teaching', false).hidden).toEqual([]);
		expect(arrangeTags(tree, [{ key: 'teaching', depth: 0 }, { key: 'indieweb', depth: 1 }]).tags.map((tag) => `${tag.depth}${tag.name}`)).toEqual(['0Teaching', '1IndieWeb']);
	});

	test('keeps tags only drafts use out of the saved file until they are organized', () => {
		const uses = { indieweb: { posts: 3, drafts: 0 }, secret: { posts: 0, drafts: 2 }, plan: { posts: 0, drafts: 1 } };
		const names = { indieweb: 'IndieWeb', secret: 'secret', plan: 'plan' };
		const all = withEveryTag(cleanTagTree({ tags: [{ name: 'IndieWeb' }] }), uses, names);
		expect(all.tags.map((tag) => tag.name)).toEqual(['IndieWeb', 'secret', 'plan']);
		expect(treeToSave(all, uses, all).tags.length).toBe(3);
		const before = cleanTagTree({ tags: [{ name: 'IndieWeb' }] });
		expect(treeToSave(all, uses, before).tags.map((tag) => tag.name)).toEqual(['IndieWeb']);
		const nested = arrangeTags(all, [{ key: 'indieweb', depth: 0 }, { key: 'plan', depth: 1 }, { key: 'secret', depth: 0 }]);
		expect(treeToSave(nested, uses, before).tags.map((tag) => tag.name)).toEqual(['IndieWeb', 'plan']);
		expect(treeToSave(addTag(before, 'Empty'), uses, before).tags.map((tag) => tag.name)).toEqual(['Empty', 'IndieWeb']);
	});

	test('counts posts and drafts under the names a rename gives', () => {
		const { uses, names } = tagUses(tree, new Map([['micro-pub', 2], ['IndieWeb', 1]]), [['Micropub', 'micropub'], ['other']]);
		expect(uses).toEqual({ micropub: { posts: 2, drafts: 1 }, indieweb: { posts: 1, drafts: 0 }, other: { posts: 0, drafts: 1 } });
		expect(usesFor(renameTag(tree, 'other', 'x'), uses, names).other).toBeDefined();
		const renamed = renameTag(cleanTagTree({ tags: [{ name: 'other' }] }), 'other', 'Else');
		expect(usesFor(renamed, uses, names).else).toEqual({ posts: 0, drafts: 1 });
	});

	test('summarizes a description', () => {
		expect(tagSummary('With [a link](/x) and *marks*.\n\nSecond.')).toBe('With a link and marks.');
	});
});

describe('tag file', () => {
	test('round-trips through Markdown', () => {
		const text = tagTreeFile(tree);
		expect(text).toBe(`---
hidden:
  - teaching
renamed:
  micro-pub: Micropub
---

# IndieWeb

My corner of the web.

## Micropub

### Bridgy

## Webmention

Replies that come back.

# Teaching
`);
		expect(parseTagTreeFile(text)).toEqual(tree);
	});

	test('keeps headings inside a description as text', () => {
		const odd = cleanTagTree({ tags: [{ name: 'a', description: '# not a tag\n\n```\n# code\n```' }] });
		expect(parseTagTreeFile(tagTreeFile(odd))).toEqual(odd);
	});

	test('reads a file without front matter', () => {
		expect(parseTagTreeFile('# One\n\nAbout one.\n\n## Two\n').tags).toEqual([{ name: 'One', depth: 0, description: 'About one.' }, { name: 'Two', depth: 1, description: '' }]);
	});
});

describe('renamed tag pages', () => {
	test('send an old tag to the new one', () => {
		expect(renamedTagPath('/tags/micro-pub/', tree)).toBe('/tags/micropub/');
		expect(renamedTagPath('/tags/micro-pub/feed.xml', tree)).toBe('/tags/micropub/feed.xml');
		expect(renamedTagPath('/tags/indieweb/', tree)).toBeUndefined();
		expect(renamedTagPath('/posts/', tree)).toBeUndefined();
	});
});

describe('editing a tag from its page', () => {
	const names = (t: TagTree) => t.tags.map((tag) => `${'-'.repeat(tag.depth)}${tag.name}`);

	test('adds a subtag, new or from elsewhere, with what is under it', () => {
		const next = editTag(tree, { tag: 'Teaching', children: ['Micropub', 'Pedagogy'] });
		expect(names(next)).toEqual(['IndieWeb', '-Webmention', 'Teaching', '-Micropub', '--Bridgy', '-Pedagogy']);
	});

	test('a subtag taken off moves up beside the tag', () => {
		expect(names(editTag(tree, { tag: 'Micropub', children: [] }))).toEqual(['IndieWeb', '-Micropub', '-Webmention', '-Bridgy', 'Teaching']);
		expect(names(editTag(tree, { tag: 'IndieWeb', children: ['Webmention'] }))).toEqual(['IndieWeb', '-Webmention', 'Teaching', 'Micropub', '-Bridgy']);
	});

	test('orders subtags and never nests a tag under its own', () => {
		expect(names(editTag(tree, { tag: 'IndieWeb', children: ['Webmention', 'Micropub'] }))).toEqual(['IndieWeb', '-Webmention', '-Micropub', '--Bridgy', 'Teaching']);
		expect(editTag(tree, { tag: 'Micropub', children: ['Bridgy', 'IndieWeb'] }).tags).toEqual(tree.tags);
		expect(editTag(tree, { tag: 'IndieWeb', parent: 'Bridgy' }).tags).toEqual(tree.tags);
	});

	test('moves a tag, renames it and describes it', () => {
		const next = editTag(tree, { tag: 'Micropub', parent: 'Teaching', name: 'Micropub API', description: 'Posting from apps.', hidden: true });
		expect(names(next)).toEqual(['IndieWeb', '-Webmention', 'Teaching', '-Micropub API', '--Bridgy']);
		expect(next.tags[3].description).toBe('Posting from apps.');
		expect(next.renamed.micropub).toBe('Micropub API');
		expect(next.hidden).toContain('micropub api');
		expect(names(editTag(tree, { tag: 'Bridgy', parent: null }))).toEqual(['IndieWeb', '-Micropub', '-Webmention', 'Teaching', 'Bridgy']);
	});

	test('a tag not yet organized joins the tree', () => {
		expect(names(editTag(tree, { tag: 'Otso', parent: 'IndieWeb', description: 'x' }))).toEqual(['IndieWeb', '-Micropub', '--Bridgy', '-Webmention', '-Otso', 'Teaching']);
	});

	test('cleans a change from a request', () => {
		expect(cleanTagChange({ tag: '#a', parent: '', children: ['b', 3, '#c'], hidden: 'yes' })).toEqual({ tag: 'a', parent: null, children: ['b', 'c'] });
		expect(cleanTagChange({})).toBeNull();
	});
});

describe('steps from the series editor', () => {
	const tree = cleanTagTree({ tags: [{ name: 'Tech', depth: 0 }, { name: 'web', depth: 1 }, { name: 'css', depth: 2 }, { name: 'ai', depth: 1 }, { name: 'art', depth: 0 }] });
	const shape = (next: TagTree) => next.tags.map((tag) => `${tag.depth} ${tag.name}`);

	test('a moved tag takes along what isn’t shown, and the rest keep their places', () => {
		expect(shape(nestTags(tree, [{ name: 'art', level: 0 }, { name: 'web', level: 1 }]))).toEqual(['0 Tech', '1 ai', '0 art', '1 web', '2 css']);
		expect(shape(nestTags(tree, [{ name: 'Tech', level: 0 }, { name: 'ai', level: 1 }, { name: 'web', level: 1 }]))).toEqual(['0 Tech', '1 ai', '1 web', '2 css', '0 art']);
	});
	test('follow one another, spelled as the tree spells them', () => {
		const steps = cleanTagSteps([{ tag: 'tech', description: ' Machines ', children: ['AI'] }, { nesting: [{ name: 'art', level: 0 }, { name: 'WEB', level: 9 }] }, null, {}]);
		const next = takeSteps(tree, steps);
		expect(shape(next)).toEqual(['0 Tech', '1 ai', '0 art', '1 web', '2 css']);
		expect(next.tags[0].description).toBe('Machines');
		expect(sameTags(next, tree)).toBe(false);
	});
	test('a new name comes last, and one another tag has is told of', () => {
		const next = takeSteps(tree, cleanTagSteps([{ nesting: [{ name: 'art', level: 0 }, { name: 'web', level: 1 }] }, { tag: 'web', name: 'internet' }]));
		expect(shape(next)).toEqual(['0 Tech', '1 ai', '0 art', '1 internet', '2 css']);
		expect(next.renamed).toEqual({ web: 'internet' });
		expect(takenNames(tree, ['poetry'], [{ tag: 'web', name: 'AI' }, { tag: 'css', name: 'Poetry' }, { tag: 'tech', name: 'TECH' }, { tag: 'art', name: 'new' }, { tag: 'ai', name: 'New' }])).toEqual(['AI', 'Poetry', 'New']);
		// Tried again after it was saved: the tag has the name already.
		expect(takenNames(next, [], [{ tag: 'web', name: 'internet' }])).toEqual([]);
	});
	test('changes to one tag in a row are one step', () => {
		expect(withStep([{ tag: 'a', description: 'x' }], { tag: 'a', parent: null })).toEqual([{ tag: 'a', description: 'x', parent: null }]);
		expect(withStep([{ tag: 'a' }], { tag: 'b' })).toHaveLength(2);
	});
});
