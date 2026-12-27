/**
 * Tag the posts already imported with the network they came from (`src/lib/source-tag.ts`).
 * `bun utils/tag-sources.ts` counts what would change; `--write` changes the files in `content/`
 * (or `--root <folder>`). New imports are tagged by the importer.
 */
import { resolve } from 'node:path';
import { tagSource } from '../src/lib/server/source-tag-markdown';
import { parsePost, PLURAL_TO_SINGULAR } from '../src/lib/server/parse-post';
import { publicationRevision } from '../src/lib/server/publishing/publication';
import { sourceTags } from '../src/lib/source-tag';

const args = process.argv.slice(2);
const root = resolve(args.includes('--root') ? args[args.indexOf('--root') + 1] : 'content');
const counts: Record<string, number> = {};
let changed = 0;
for (const path of (await Array.fromAsync(new Bun.Glob('*/*.md').scan({ cwd: root }))).sort()) {
	const [folder, name] = path.split('/');
	if (!Object.hasOwn(PLURAL_TO_SINGULAR, folder)) continue;
	const file = resolve(root, path);
	const before = await Bun.file(file).text();
	const after = tagSource(before);
	if (!after) continue;
	const [old, next] = [parsePost(before, folder, name), parsePost(after, folder, name)];
	// A changed revision would send the post's Webmentions again.
	if ((await publicationRevision(old)) !== (await publicationRevision(next))) throw new Error(`Tagging would change the revision of ${path}`);
	const { category: _a, ...left } = { ...old, properties: { ...old.properties, category: undefined } };
	const { category: _b, ...right } = { ...next, properties: { ...next.properties, category: undefined } };
	if (!Bun.deepEquals(left, right)) throw new Error(`Tagging would change more than the tags of ${path}`);
	for (const tag of sourceTags(next.properties?.['pesos-source'])) counts[tag] = (counts[tag] ?? 0) + 1;
	if (args.includes('--write')) await Bun.write(file, after);
	changed++;
}
console.log(JSON.stringify({ mode: args.includes('--write') ? 'write' : 'dry-run', changed, tags: counts }));
