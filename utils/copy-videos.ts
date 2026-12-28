/**
 * The site's own copies of the YouTube and Vimeo videos in posts, so they outlast the originals and
 * can have a Timelens timeline. Two steps, which may run on different computers:
 *
 * - `bun run copy-videos fetch` asks each video whose it is and downloads those still up into
 *   .video-copies/ (`<site>-<id>.mp4`, and what is known of it in `<site>-<id>.json`). It needs yt-dlp
 *   and ffmpeg, and a home connection: YouTube and Vimeo turn data centers away.
 * - `bun run copy-videos store` puts what is there in the files bucket and lists it in
 *   src/lib/data/video-copies.json, which pages are built from. It needs CLOUDFLARE_ACCOUNT_ID and
 *   CLOUDFLARE_API_TOKEN. Then `bun run timelens` makes the timelines.
 *
 * Every video is archived (Casey, 2026-12-27), but only Casey's own (`isOwnVideo`) are put where the site
 * serves them; the others stay in .video-copies/. What is already there isn't fetched again, so a stopped
 * run carries on. `--list` with `fetch` downloads nothing and prints every video, whose it is and
 * whether it is still up.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { unstable_readConfig } from 'wrangler';
import { embeddedVideos, isOwnVideo, playerAddress, videoKey, watchAddress, type EmbeddedVideo, type VideoCopy } from '../src/lib/embedded-video';

const DIR = '.video-copies';
const MANIFEST = 'src/lib/data/video-copies.json';
/** H.264 and AAC in an MP4, which every browser plays: Casey's own at up to 1080 lines, others' at 720. */
const format = (own: boolean) => ['-S', `vcodec:h264,res:${own ? 1080 : 720},acodec:aac`, '--merge-output-format', 'mp4', '--remux-video', 'mp4', '--postprocessor-args', 'ffmpeg:-movflags +faststart'];

const copies: Record<string, VideoCopy> = JSON.parse(await readFile(MANIFEST, 'utf8'));
const fileName = (video: EmbeddedVideo) => `${video.site}-${video.id}`;

/** Vimeo's own pages want a login; its player, asked for by the site that embeds it, doesn't. */
const source = (video: EmbeddedVideo) => (video.site === 'vimeo' ? ['--referer', 'https://caseyagollan.com/', playerAddress(video)] : [watchAddress(video)]);

async function about(video: EmbeddedVideo): Promise<Omit<VideoCopy, 'src'> | number> {
	const address = encodeURIComponent(watchAddress(video));
	const response = await fetch(video.site === 'youtube' ? `https://www.youtube.com/oembed?format=json&url=${address}` : `https://vimeo.com/api/oembed.json?url=${address}`, { signal: AbortSignal.timeout(30_000) });
	if (!response.ok) return response.status;
	const { title = '', author_name = '', author_url = '' } = (await response.json()) as Record<string, string>;
	return { title, author: author_name, authorUrl: author_url };
}

async function fetchVideos(list: boolean): Promise<void> {
	const videos = new Map<string, EmbeddedVideo>();
	for await (const path of new Bun.Glob('content/*/*.md').scan('.')) for (const video of embeddedVideos(await readFile(path, 'utf8'))) videos.set(videoKey(video), video);
	await mkdir(DIR, { recursive: true });
	for (const [key, video] of videos) {
		if (!list && (copies[key] || (await Bun.file(`${DIR}/${fileName(video)}.json`).exists()))) continue;
		const known = await about(video);
		if (list) console.log([key, typeof known === 'number' ? `gone (${known})` : `${known.author}: ${known.title}`, copies[key] ? 'copied' : ''].join('\t'));
		if (list || typeof known === 'number') continue;
		const child = Bun.spawn(['yt-dlp', '--ignore-config', '--no-playlist', '--sleep-interval', '5', '--max-sleep-interval', '15', ...format(isOwnVideo(known)), '-o', `${DIR}/${fileName(video)}.%(ext)s`, ...source(video)], { stdout: 'inherit', stderr: 'inherit' });
		if ((await child.exited) !== 0) {
			// Tried again next time; the post keeps the original player until then.
			console.log(`[copy-videos] left out ${key}`);
			continue;
		}
		await writeFile(`${DIR}/${fileName(video)}.json`, JSON.stringify(known));
	}
}

async function storeVideos(): Promise<void> {
	const { r2_buckets, vars } = unstable_readConfig({ config: resolve('wrangler.jsonc') });
	const bucket = r2_buckets.find(({ binding }) => binding === 'PUBLISHING_MEDIA')?.bucket_name;
	const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = Bun.env;
	if (!bucket || !account || !token) throw new Error('CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required');
	for (const name of (await readdir(DIR)).filter((file) => file.endsWith('.json')).sort()) {
		const [, site, id] = name.match(/^(youtube|vimeo)-([\w-]+)\.json$/) ?? [];
		if (!site) continue;
		const known: Omit<VideoCopy, 'src'> = JSON.parse(await readFile(`${DIR}/${name}`, 'utf8'));
		if (!isOwnVideo(known)) continue;
		const film = Bun.file(`${DIR}/${site}-${id}.mp4`);
		const key = `publishing/videos/${site}-${id}.mp4`;
		const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/r2/buckets/${bucket}/objects/${key}`, {
			method: 'PUT',
			headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'video/mp4', 'Cache-Control': 'public, max-age=31536000, immutable' },
			body: film
		});
		if (!response.ok) throw new Error(`${key}: HTTP ${response.status}`);
		copies[`${site}:${id}`] = { src: new URL(key, String(vars.PUBLISHING_MEDIA_BASE_URL)).href, ...known };
		await writeFile(MANIFEST, `${JSON.stringify(Object.fromEntries(Object.entries(copies).sort(([a], [b]) => (a < b ? -1 : 1))), null, '\t')}\n`);
		console.log(`[copy-videos] stored ${key} (${(film.size / 1e6).toFixed(1)} MB)`);
	}
}

const step = process.argv[2];
if (step === 'fetch') await fetchVideos(process.argv.includes('--list'));
else if (step === 'store') await storeVideos();
else throw new Error('Say fetch or store');
