/**
 * Show the AT Protocol records the site would write to Casey's repository, from the posts in
 * `content/`, without signing in or writing anything:
 *
 *   bun utils/atproto-records.ts            # every record, as JSON lines
 *   bun utils/atproto-records.ts --summary  # counts only
 *
 * The live writes happen in the Worker's cron (`processAtproto` in delivery.ts), only while
 * `PUBLISHING_ATPROTO` is "true". This reads the public repository once, to leave alone the
 * bookmarks another app already saved there.
 */
import { readdirSync, readFileSync } from 'node:fs';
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
const { publications } = await createPublicationManifest(posts);

/** A bucket with nothing in it: a dry run reads the state and never writes it. */
const empty = { get: async () => null, put: async () => { throw new Error('dry run'); } } as unknown as R2Bucket;
const writes: PlannedWrite[] = [];
const result = await syncAtprotoRecords(empty, { service: 'https://bsky.social' }, publications, { dryRun: true, fetcher: fetch, onWrite: write => writes.push(write) });

if (process.argv.includes('--summary')) {
	const count = (collection: string) => writes.filter(write => write.collection === collection).length;
	console.log(JSON.stringify({ ...result, byCollection: Object.fromEntries([...new Set(writes.map(write => write.collection))].map(collection => [collection, count(collection)])) }, null, 1));
} else {
	for (const write of writes) console.log(JSON.stringify(write));
}
