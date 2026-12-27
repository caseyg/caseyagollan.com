/**
 * Small copies of the newest photos, for the Photos tile on /posts (`posts/PostsBrowse`).
 * The originals are megabytes each and the site keeps no smaller ones, so the build makes these
 * few: it reads the newest photo posts, fetches each one's first picture and writes a square
 * JPEG to static/thumbs/photos/, named by `photoThumbPath`, which is where the page looks.
 *
 * Nothing here may fail a build: a picture that can't be fetched or read is left out, and the
 * tile shows the photos-per-year squares under it instead. sharp comes with wrangler (miniflare).
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { BROWSE_PHOTOS, photoThumbPath } from '../src/lib/posts-browse';

const POSTS = 'content/photos';
const OUT = 'static';
const SIDE = 192;
/** A few more than the tile shows, in case a file's name and its post's date disagree about the order. */
const NEWEST = BROWSE_PHOTOS * 3;
const TIMEOUT = 20_000;

/** The first picture in a post's front matter: `photo:` as a list of `url:` entries or of bare addresses. */
export function firstPhoto(markdown: string): string | undefined {
	const front = /^---\n([\s\S]*?)\n---/.exec(markdown)?.[1] ?? '';
	const block = /^photo:\s*\n((?:[ \t]+.*\n?)+)/m.exec(front + '\n')?.[1] ?? /^photo:\s*(\S.*)$/m.exec(front)?.[1] ?? '';
	return /https?:\/\/[^\s"']+/.exec(block)?.[0];
}

async function main() {
	const started = performance.now();
	let sharp: (typeof import('sharp'))['default'];
	try {
		sharp = (await import('sharp')).default;
	} catch {
		console.log('[thumbs] sharp is not installed; skipping');
		return;
	}
	const files = (await readdir(POSTS).catch(() => [] as string[])).filter((name) => name.endsWith('.md')).sort().reverse().slice(0, NEWEST);
	const urls = (await Promise.all(files.map(async (name) => firstPhoto(await readFile(`${POSTS}/${name}`, 'utf8'))))).filter((url): url is string => !!url);
	await rm(`${OUT}/thumbs/photos`, { recursive: true, force: true });
	await mkdir(`${OUT}/thumbs/photos`, { recursive: true });
	const made = await Promise.all(
		urls.map(async (url) => {
			try {
				const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
				if (!response.ok) throw new Error(`${response.status}`);
				// `rotate()` with no angle turns the picture the way its EXIF says, before the tag is dropped.
				const small = await sharp(Buffer.from(await response.arrayBuffer())).rotate().resize(SIDE, SIDE, { fit: 'cover', position: 'attention' }).jpeg({ quality: 72, mozjpeg: true }).toBuffer();
				await writeFile(`${OUT}${photoThumbPath(url)}`, small);
				return true;
			} catch (error) {
				console.log(`[thumbs] left out ${url}: ${error instanceof Error ? error.message : error}`);
				return false;
			}
		})
	);
	console.log(`[thumbs] ${made.filter(Boolean).length} of ${urls.length} photo thumbnails in ${((performance.now() - started) / 1000).toFixed(1)}s`);
}

if (import.meta.main) await main().catch((error) => console.log(`[thumbs] skipped: ${error instanceof Error ? error.message : error}`));
