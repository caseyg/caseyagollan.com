/**
 * Brings Casey's Tumblr archive (2008 to 2020) and Tumblr likes into the content repository as
 * archive imports: every file is marked `_pesosArchive: true`, so nothing is ever sent for it
 * (docs/indieweb-publishing/PESOS.md, "Archive imports"). Reads only; writes posts under --out,
 * pictures and sounds under --media-out named by hash, and a report.
 *
 *   bun utils/import-tumblr.ts --export <unzipped export: html/, media/> --jekyll <_posts/tumblr>
 *     --wordpress <folder of WordPress XML> [--likes <copy of Otso chronicle.db>]
 *     --out <content checkout> --media-out <folder> [--report report.json]
 *
 * Posts kept private or never published (`NEVER_IMPORT`, and any not `publish` in the WordPress
 * export) are left out, and so is any post the WordPress export doesn't list: those are held for
 * Casey to look at and named in the report.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { stringify } from 'yaml';
import {
	BLOG_HOST, NEVER_IMPORT, bodyFormat, dropBrokenLinks, ownPageLink, playerUrl, convertPost, fromUtc, indexMedia, ownPostId, parseExportPage, parseJekyll, parseWordPress,
	type ImportedPost, type JekyllPost, type WordPressItem
} from './lib/tumblr';
import { likeFile, type TumblrLike } from './lib/tumblr-likes';

const { values } = parseArgs({ options: { export: { type: 'string' }, jekyll: { type: 'string' }, wordpress: { type: 'string' }, likes: { type: 'string' }, out: { type: 'string' }, 'media-out': { type: 'string' }, report: { type: 'string' } } });
const need = (key: keyof typeof values) => { const value = values[key]; if (typeof value !== 'string') throw new Error(`--${key} is needed`); return value; };
const exportDir = need('export'), out = need('out'), mediaOut = need('media-out');
export const MEDIA_BASE = 'https://files.caseyagollan.com/publishing/tumblr/';

// Sources
const wordpress = new Map<string, WordPressItem>();
for (const name of readdirSync(need('wordpress')).filter(name => name.endsWith('.xml'))) for (const [id, item] of parseWordPress(readFileSync(join(need('wordpress'), name), 'utf8'))) wordpress.set(id, item);
const jekyll = new Map<string, JekyllPost>();
for (const name of readdirSync(need('jekyll'))) { const post = parseJekyll(readFileSync(join(need('jekyll'), name), 'utf8')); if (post) jekyll.set(post.id, post); }
const mediaDir = join(exportDir, 'media');
const media = indexMedia(existsSync(mediaDir) ? readdirSync(mediaDir) : []);
const htmlDir = join(exportDir, 'html');
const pages = readdirSync(htmlDir).filter(name => /^\d+\.html$/.test(name)).map(name => name.replace('.html', ''));

const report = { posts: 0, byFolder: {} as Record<string, number>, byYear: {} as Record<string, number>, reblogs: 0, markdown: 0, html: 0, never: [] as string[], unpublished: [] as { id: string; status: string }[], held: [] as string[], notes: {} as Record<string, string[]>, media: 0, mediaBytes: 0, likes: 0, likesByYear: {} as Record<string, number>, files: [] as string[] };
const posts: ImportedPost[] = [];
for (const id of pages) {
	if (NEVER_IMPORT.has(id)) { report.never.push(id); continue; }
	const item = wordpress.get(id);
	if (!item) { report.held.push(id); continue; }
	if (item.status !== 'publish') { report.unpublished.push({ id, status: item.status }); continue; }
	posts.push(convertPost(id, { page: parseExportPage(readFileSync(join(htmlDir, `${id}.html`), 'utf8')), wordpress: item, jekyll: jekyll.get(id), media: media.get(id) ?? [] }));
}

// Addresses: one slug per day, so a repeat gets -2, -3.
const taken = new Set<string>();
const permalink = new Map<string, string>();
for (const post of posts.sort((a, b) => a.date.localeCompare(b.date))) {
	const day = post.date.slice(0, 10);
	let slug = post.slug, n = 1;
	while (taken.has(`${day}/${slug}`)) slug = `${post.slug}-${++n}`;
	taken.add(`${day}/${slug}`);
	post.slug = slug;
	permalink.set(post.id, `/${day.replaceAll('-', '/')}/${slug}/`);
}

const allTags = new Set(posts.flatMap(post => post.tags.map(tag => tag.toLowerCase())));
const copied = new Map<string, string>();
function mediaUrl(file: string): string {
	let url = copied.get(file);
	if (!url) {
		const bytes = readFileSync(join(mediaDir, file));
		const name = `${createHash('sha256').update(bytes).digest('hex')}${extname(file).toLowerCase().replace('.jpeg', '.jpg')}`;
		mkdirSync(mediaOut, { recursive: true });
		if (!existsSync(join(mediaOut, name))) { copyFileSync(join(mediaDir, file), join(mediaOut, name)); report.media++; report.mediaBytes += bytes.length; }
		url = MEDIA_BASE + name;
		copied.set(file, url);
	}
	return url;
}

for (const post of posts) {
	let html = post.html
		.replace(/(src|href)="media:([^"]+)"/g, (_, attr, file) => existsSync(join(mediaDir, file)) ? `${attr}="${mediaUrl(file)}"` : `${attr}=""`)
		.replace(/href="([^"]+)"/g, (whole, href) => { const id = ownPostId(href.replace(/&amp;/g, '&')); const to = (id && permalink.get(id)) || ownPageLink(href.replace(/&amp;/g, '&'), allTags); return to ? `href="${to}"` : whole; });
	html = dropBrokenLinks(html);
	let body = bodyFormat(html);
	// A bare YouTube or Vimeo address on its own line becomes a player in Markdown; in HTML it needs the iframe.
	if (post.embed) body = body.format === 'markdown'
		? { format: 'markdown', content: `${post.embed}\n\n${body.content}`.trim() }
		: { format: 'html', content: `<iframe src="${playerUrl(post.embed)}" width="640" height="360" allowfullscreen></iframe>\n${body.content}` };
	const front: Record<string, unknown> = {
		date: post.date,
		...(post.title ? { title: post.title } : {}),
		...(post.bookmarkOf ? { bookmarkOf: post.bookmarkOf } : {}),
		...(post.photos.length ? { photo: post.photos.map(photo => ({ url: mediaUrl(photo.file), alt: photo.alt })) } : {}),
		...(post.video ? { video: [{ url: mediaUrl(post.video) }] } : {}),
		...(post.audio ? { audio: [{ url: mediaUrl(post.audio) }] } : {}),
		category: post.tags,
		syndication: [post.original],
		'pesos-source': [`tumblr:post:${post.id}`],
		_pesosArchive: true,
		_micropubContentFormat: body.format
	};
	const path = `${post.folder}/${post.date.slice(0, 10)}-${post.slug}.md`;
	mkdirSync(join(out, post.folder), { recursive: true });
	writeFileSync(join(out, path), `---\n${stringify(front, { lineWidth: 0 })}---\n${body.content ? `${body.content.trim()}\n` : ''}`);
	report.files.push(path);
	report.posts++;
	report.byFolder[post.folder] = (report.byFolder[post.folder] ?? 0) + 1;
	report.byYear[post.date.slice(0, 4)] = (report.byYear[post.date.slice(0, 4)] ?? 0) + 1;
	report[body.format]++;
	if (post.reblog) report.reblogs++;
	if (post.notes.length) report.notes[post.id] = post.notes;
}

if (values.likes) {
	const { Database } = await import('bun:sqlite');
	const db = new Database(values.likes, { readonly: true });
	const rows = db.query(`SELECT source_id, end_time, object FROM events WHERE type = 'LikeAction'`).all() as { source_id: string; end_time: string; object: string }[];
	for (const row of rows) {
		const like: TumblrLike = { id: row.source_id.replace(/^like-/, ''), likedAt: fromUtc(row.end_time.replace('T', ' ').replace(/(\.\d+)?Z?$/, '')), ...JSON.parse(row.object) };
		const file = likeFile(like);
		if (!file) continue;
		mkdirSync(join(out, 'likes'), { recursive: true });
		writeFileSync(join(out, file.path), file.text);
		report.files.push(file.path);
		report.likes++;
		report.likesByYear[like.likedAt.slice(0, 4)] = (report.likesByYear[like.likedAt.slice(0, 4)] ?? 0) + 1;
	}
}

const summary = { ...report, files: report.files.length, blog: BLOG_HOST };
writeFileSync(values.report ?? join(mediaOut, 'tumblr-import-report.json'), JSON.stringify({ ...summary, paths: report.files }, null, 2));
console.log(JSON.stringify(summary, null, 2));
