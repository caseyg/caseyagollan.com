/**
 * Timelens timelines (https://timelens.blinry.org) for every video file in the posts: a strip in which
 * each column is one moment's colours, and a grid of small frames with a WebVTT file saying where each
 * moment's frame is. They are the files the `timelens` command line tool writes, in its format, made
 * with ffmpeg instead, which turns a phone's sideways recording upright and is a package everywhere.
 *
 * Writes static/timelens/<id>.jpg, <id>-01.jpg and <id>.vtt, and src/lib/data/timelens.json (address to
 * id), which `measureMedia` reads. A video that has its files is left alone, and files of videos no post
 * holds any more are deleted. A YouTube or Vimeo player in a post, or a bookmark of a video there, gets a timeline too, listed under the
 * player's address and made from the archived copy in .video-copies/ (`utils/copy-videos.ts`), which stays
 * private; where there is no copy, as in the workflow, it is passed over and `--check` doesn't miss it. Run by the content sync workflow after new posts, or by hand:
 * `bun run timelens`. Needs ffmpeg and ffprobe, but not with `--check`, which makes nothing and fails
 * when there is something to make or delete.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import COPIES from '../src/lib/data/video-copies.json';
import { bookmarkedVideo, playerAddress, type VideoCopy } from '../src/lib/embedded-video';
import { createPostReader } from '../src/lib/server/build-posts';
import { players } from '../src/lib/server/media-gallery';
import { imageSize, thumbnailCount, timelensVtt, videoAddresses, GRID_COLUMNS } from './lib/timelens';

const OUT = 'static/timelens';
const MANIFEST = 'src/lib/data/timelens.json';
const WIDTH = 1000;
const HEIGHT = 100;
const THUMBNAIL_HEIGHT = 90;
/** Larger than anything the site stores; keeps a mistaken address from filling the disk. */
const MAX_BYTES = 1024 * 1024 * 1024;

async function run(cmd: string[]): Promise<string> {
	const child = Bun.spawn(cmd, { stdout: 'pipe', stderr: 'pipe' });
	const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
	if (code !== 0) throw new Error(`${cmd[0]}: ${err.trim().split('\n').at(-1)}`);
	return out.trim();
}

async function make(url: string, id: string, copy?: string): Promise<void> {
	const work = await mkdtemp(`${tmpdir()}/timelens-`);
	try {
		const film = copy ?? `${work}/film`;
		if (!copy) {
			const response = await fetch(url, { signal: AbortSignal.timeout(300_000) });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			if (Number(response.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error('too large');
			await Bun.write(film, response);
		}
		const duration = Number(await run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', film]));
		if (!(duration > 0)) throw new Error('no duration');
		const count = thumbnailCount(duration);
		const rows = Math.ceil(count / GRID_COLUMNS);
		// The last frame is held a little, so rounding never leaves a grid short of frames (and black at its end).
		const frames = (n: number) => `tpad=stop_mode=clone:stop_duration=${Math.max(1, duration / 10)},fps=${n}/${duration}`;
		const picture = (filter: string, name: string, quality = '5') => run(['ffmpeg', '-v', 'error', '-y', '-i', film, '-an', '-sn', '-vf', filter, '-frames:v', '1', '-q:v', quality, `${work}/${name}`]);
		await picture(`${frames(WIDTH)},scale=1:${HEIGHT}:flags=area,setsar=1,tile=${WIDTH}x1`, 'timeline.jpg');
		await picture(`${frames(count)},scale=trunc(dar*${THUMBNAIL_HEIGHT}/2)*2:${THUMBNAIL_HEIGHT},setsar=1,trim=end_frame=${count},tile=${GRID_COLUMNS}x${rows}`, 'grid.jpg', copy ? '9' : '5');
		const grid = imageSize(await run(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', `${work}/grid.jpg`]));
		await writeFile(`${work}/film.vtt`, timelensVtt({ duration, count, file: `${id}-01.jpg`, width: grid.width / GRID_COLUMNS, height: grid.height / rows }));
		for (const [from, to] of [['timeline.jpg', `${id}.jpg`], ['grid.jpg', `${id}-01.jpg`], ['film.vtt', `${id}.vtt`]]) await Bun.write(`${OUT}/${to}`, Bun.file(`${work}/${from}`));
	} finally {
		await rm(work, { recursive: true, force: true });
	}
}

if (import.meta.main) {
	await mkdir(OUT, { recursive: true });
	const addresses = new Set<string>();
	/** YouTube and Vimeo players' addresses, and where the archived copy of each would be. */
	const embeds = new Map<string, string>();
	const files: Record<string, string> = {};
	for await (const path of new Bun.Glob('content/*/*.md').scan('.')) {
		files[`/${path}`] = await readFile(path, 'utf8');
		for (const url of videoAddresses(files[`/${path}`])) addresses.add(url);
	}
	for (const post of await createPostReader(files, false)()) for (const video of [...players(post), bookmarkedVideo(post) ?? []].flat()) embeds.set(playerAddress(video), `.video-copies/${video.site}-${video.id}.mp4`);
	// The site's own copies of YouTube and Vimeo videos are played in posts that only name the original.
	for (const { src } of Object.values(COPIES as Record<string, VideoCopy>)) addresses.add(src);
	const before: Record<string, string> = JSON.parse(await readFile(MANIFEST, 'utf8').catch(() => '{}'));
	if (process.argv.includes('--check')) {
		const current = [...addresses].every((url) => before[url]) && Object.keys(before).every((url) => addresses.has(url) || embeds.has(url));
		console.log(current ? '[timelens] every video has a timeline' : '[timelens] timelines are out of date');
		process.exit(current ? 0 : 1);
	}
	const after: Record<string, string> = {};
	for (const url of [...addresses, ...embeds.keys()].sort()) {
		const id = createHash('sha256').update(url).digest('hex').slice(0, 16);
		if (before[url] !== id || !(await Bun.file(`${OUT}/${id}.vtt`).exists())) {
			const copy = embeds.get(url);
			if (copy && !(await Bun.file(copy).exists())) continue;
			try {
				await make(url, id, copy);
				console.log(`[timelens] made ${url}`);
			} catch (error) {
				// Tried again next time; its player shows without a timeline until then.
				console.log(`[timelens] left out ${url}: ${error instanceof Error ? error.message : error}`);
				continue;
			}
		}
		after[url] = id;
	}
	const ids = new Set(Object.values(after));
	for (const name of await readdir(OUT)) if (!ids.has(name.replace(/(-\d+)?\.\w+$/, ''))) await rm(`${OUT}/${name}`);
	await writeFile(`${MANIFEST}.new`, `${JSON.stringify(after, null, '\t')}\n`);
	await rename(`${MANIFEST}.new`, MANIFEST);
	console.log(`[timelens] ${ids.size} of ${addresses.size + embeds.size} videos have a timeline`);
}
