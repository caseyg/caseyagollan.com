/**
 * Show the AT Protocol records the site would write to Casey's repository, from the posts in
 * `content/`, without signing in or writing anything:
 *
 *   bun utils/atproto-records.ts            # every record, as JSON lines
 *   bun utils/atproto-records.ts --summary  # counts only
 *
 * With `--write` it really writes them, signed in with an app password from the environment
 * (`BLUESKY_APP_PASSWORD=… bun utils/atproto-records.ts --write`), keeping what it wrote in
 * `.atproto-records.json` (ignored by git) so a second run only writes what changed. That lets the
 * Bluesky card be tried before the Worker's switch is on; the Worker later rewrites the same
 * records under the same keys, which changes nothing.
 *
 * `--only <path>` limits it to one article (with the publication it belongs to), e.g.
 * `--only /2026/12/06/stealing-fonts-from-ai-labs/`; nothing is removed in that mode.
 *
 * The live writes happen in the Worker's cron (`processAtproto` in delivery.ts), only while
 * `PUBLISHING_ATPROTO` is "true". This reads the public repository once, to leave alone the
 * bookmarks another app already saved there.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createPostReader } from '../src/lib/server/build-posts';
import { createPublicationManifest } from '../src/lib/server/publishing/publication';
import { syncAtprotoRecords, type PlannedWrite } from '../src/lib/server/publishing/atproto-records';

const root = join(import.meta.dir, '..', 'content');
const files: Record<string, string> = {};
for (const folder of readdirSync(root, { withFileTypes: true })) {
	if (!folder.isDirectory()) continue;
	for (const file of readdirSync(join(root, folder.name))) if (file.endsWith('.md')) files[`/content/${folder.name}/${file}`] = readFileSync(join(root, folder.name, file), 'utf8');
}
const posts = await createPostReader(files, false)();
const { publications: all } = await createPublicationManifest(posts);
const onlyAt = process.argv.indexOf('--only');
const only = onlyAt > 0 ? process.argv[onlyAt + 1] : undefined;
const publications = only ? all.filter(publication => new URL(publication.url).pathname === only && publication.document) : all;
if (only && !publications.length) throw new Error(`No article at ${only}`);

const write = process.argv.includes('--write');
const stateFile = join(import.meta.dir, '..', '.atproto-records.json');
/** A bucket of one file on disk for `--write`; a dry run starts from nothing and never writes. */
let etag = 0;
const bucket = {
	get: async () => write && existsSync(stateFile) ? { etag: String(etag), json: async () => JSON.parse(readFileSync(stateFile, 'utf8')) } : null,
	put: async (_key: string, data: string) => { if (!write) throw new Error('dry run'); writeFileSync(stateFile, data); return { etag: String(++etag) }; }
} as unknown as R2Bucket;
const password = process.env.BLUESKY_APP_PASSWORD;
if (write && !password) throw new Error('Set BLUESKY_APP_PASSWORD to an app password for caseyagollan.com');
const writes: PlannedWrite[] = [];
const result = await syncAtprotoRecords(bucket, { service: 'https://bsky.social', identifier: 'caseyagollan.com', ...(password ? { password } : {}) }, publications, write ? { fetcher: fetch, imageFetcher: fetch, budget: 100, removals: !only } : { dryRun: true, fetcher: fetch, removals: !only, onWrite: planned => writes.push(planned) });
if (write) { console.log(JSON.stringify(result, null, 1)); process.exit(0); }

if (process.argv.includes('--summary')) {
	const count = (collection: string) => writes.filter(write => write.collection === collection).length;
	console.log(JSON.stringify({ ...result, byCollection: Object.fromEntries([...new Set(writes.map(write => write.collection))].map(collection => [collection, count(collection)])) }, null, 1));
} else {
	for (const write of writes) console.log(JSON.stringify(write));
}
