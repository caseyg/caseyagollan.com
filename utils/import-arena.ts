/**
 * The Are.na backfill: every public block, channel and connection of Casey's that the site has no post
 * for yet, written into a content checkout and marked `_pesosArchive`, so nothing is sent for them.
 * The cron (`pesos/importer.ts`) takes everything after `PESOS_ARENA_SINCE`.
 *
 *   bun utils/import-arena.ts [--root <content folder>] [--saved <folder>] [--write]
 *
 * A dry run counts what would be written. `--write` copies the pictures to the media bucket through
 * the Cloudflare API (`CLOUDFLARE_API_TOKEN`) and writes the files. `--saved` keeps what Are.na
 * answered and which pictures are copied, so a run that stops can go on where it was.
 */
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { getPostPermalink } from '../src/lib/posts-types';
import { isVisible, type ArenaItem } from '../src/lib/arena';
import { parsePost } from '../src/lib/server/parse-post';
import { readDocument, updateDocument } from '../src/lib/server/publishing/document';
import { archivePicture, socialImageKey } from '../src/lib/server/publishing/social-media';
import { arenaBlocks, arenaChannels, arenaContents, arenaFile, planArena, type ArenaChannel, type ArenaPost } from '../src/lib/server/publishing/pesos/arena';

const ACCOUNT = '78689551a1a65e36adcd6f3d72a3cacb';
const BUCKET = 'caseyagollan-content';
const { values: args } = parseArgs({ options: { root: { type: 'string', default: 'content' }, saved: { type: 'string', default: '.arena-import' }, write: { type: 'boolean', default: false } } });
const root = resolve(args.root);
const saved = (name: string) => Bun.file(join(resolve(args.saved), name));
await mkdir(resolve(args.saved), { recursive: true });

async function get(url: string): Promise<any> {
	for (let attempt = 0; attempt < 6; attempt++) {
		const response = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
		if (response.ok) return response.json();
		if (response.status !== 429 && response.status < 500) throw new Error(`Are.na: ${response.status} for ${url}`);
		const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000 - Date.now();
		await Bun.sleep(Math.min(Math.max(reset || 0, 3_000), 65_000));
	}
	throw new Error('Are.na did not answer');
}

let known: { channels: ArenaChannel[]; blocks: ArenaItem[] };
if (await saved('arena.json').exists()) known = await saved('arena.json').json();
else {
	const listed = (await arenaChannels(get)).filter(isVisible);
	const user = (listed.find((channel) => channel.owner?.slug === 'casey-gollan')?.owner as { id: number }).id;
	const channels: ArenaChannel[] = [];
	for (const channel of listed) channels.push({ channel, contents: await arenaContents(get, channel, user) });
	known = { channels, blocks: await arenaBlocks(get) };
	await Bun.write(saved('arena.json'), JSON.stringify(known));
}

const posts = new Map<string, ArenaPost>();
const occupied: string[] = [];
for (const path of await Array.fromAsync(new Bun.Glob('*/*.md').scan({ cwd: root }))) {
	occupied.push(path);
	const content = await Bun.file(join(root, path)).text();
	if (!content.includes('arena:')) continue;
	const { properties } = readDocument(content);
	const [folder, name] = path.split('/');
	for (const id of properties['pesos-source'] ?? []) if (typeof id === 'string' && id.startsWith('arena:')) posts.set(id, { path, properties, permalink: new URL(getPostPermalink(parsePost(content, folder, name)), 'https://caseyagollan.com').href });
}
const plan = planArena(known.channels, known.blocks, { posts, occupied, timeZone: 'America/New_York', origin: 'https://caseyagollan.com' });
const years: Record<string, number> = {};
for (const post of plan.create) years[post.path.split('/')[1].slice(0, 4)] = (years[post.path.split('/')[1].slice(0, 4)] ?? 0) + 1;
console.log(JSON.stringify({ mode: args.write ? 'write' : 'dry-run', bookmarks: plan.create.filter((post) => post.path.startsWith('bookmarks/')).length, collections: plan.create.filter((post) => post.path.startsWith('collections/')).length, updates: plan.update.length, pictures: plan.create.filter((post) => post.picture).length, thumbnails: plan.create.filter((post) => post.thumbnail).length, years }, null, 1));
if (!args.write) process.exit();

const pictures: Record<string, string> = (await saved('pictures.json').exists()) ? await saved('pictures.json').json() : {};
/** Puts a picture in the media bucket under the hash of its bytes, as the site's own importer does. */
async function put(bytes: Uint8Array, type: string): Promise<string> {
	const key = `publishing/${await socialImageKey(bytes, type)}`;
	const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/r2/buckets/${BUCKET}/objects/${key}`;
	for (let attempt = 0; ; attempt++) {
		const response = await fetch(url, { method: 'PUT', headers: { authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable' }, body: new Uint8Array(bytes) });
		if (response.ok) return `https://files.caseyagollan.com/${key}`;
		if (attempt === 4) throw new Error(`Storage answered ${response.status}`);
		await Bun.sleep(response.status === 429 ? 60_000 : 2_000);
	}
}
const copy = archivePicture(put, (url, init) => fetch(url, init))!;
const failed: string[] = [];
const store = async (url: string) => {
	if (pictures[url]) return pictures[url];
	const address = (await copy(url)) ?? (await copy(url));
	if (address) pictures[url] = address;
	else failed.push(url);
	return address;
};
let next = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
	while (next < plan.create.length) {
		const index = next++;
		const file = await arenaFile(plan.create[index], store, { archive: true });
		await mkdir(dirname(join(root, file.path)), { recursive: true });
		await Bun.write(join(root, file.path), file.content);
		if (index % 50 === 0) { await Bun.write(saved('pictures.json'), JSON.stringify(pictures)); console.log(`${index} of ${plan.create.length}`); }
	}
}));
for (const change of plan.update) await Bun.write(join(root, change.path), updateDocument(await Bun.file(join(root, change.path)).text(), { replace: change.replace }));
await Bun.write(saved('pictures.json'), JSON.stringify(pictures));
console.log(JSON.stringify({ written: plan.create.length, updated: plan.update.length, notCopied: failed }));
