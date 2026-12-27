/**
 * Casey's Tumblr likes (2011 to 2017), read from Otso's copy (chronicle.db, `LikeAction` events),
 * as like posts. Archive imports like the posts: marked `_pesosArchive: true`, tagged `tumblr`.
 * A like names the post and whose it was; it doesn't copy their words or pictures.
 */
import { stringify } from 'yaml';

export interface TumblrLike {
	/** The liked post's Tumblr id. */
	id: string;
	/** When Casey liked it, New York time with offset. */
	likedAt: string;
	url?: string;
	name?: string;
	text?: string;
	kind?: string;
	author?: string;
}

export function likeFile(like: TumblrLike): { path: string; text: string } | undefined {
	if (!like.url || !/^https?:\/\//.test(like.url) || !/^\d+$/.test(like.id) || !like.likedAt) return;
	const url = like.url.replace(/^http:/, 'https:');
	const label = oneLine(like.name) || cut(oneLine(like.text), 140);
	const front = {
		date: like.likedAt,
		'like-of': [url],
		category: ['tumblr'],
		'pesos-source': [`tumblr:like:${like.id}`],
		_pesosArchive: true,
		_micropubContentFormat: 'markdown'
	};
	const who = like.author ? oneLine(like.author) : '';
	const body = [label && `[${escape(label)}](${url})`, who && `— ${escape(who)}`].filter(Boolean).join(' ');
	return { path: `likes/${like.likedAt.slice(0, 10)}-tumblr-${like.id}.md`, text: `---\n${stringify(front, { lineWidth: 0 })}---\n${body ? `${body}\n` : ''}` };
}

/** At most `max` characters, ending at a word, with an ellipsis when cut. */
function cut(text: string, max: number): string {
	if (text.length <= max) return text;
	const head = text.slice(0, max - 1);
	return `${head.slice(0, Math.max(head.lastIndexOf(' '), 1)).replace(/[\s,.;:–—-]+$/, '')}…`;
}
function oneLine(value: unknown): string { return typeof value === 'string' ? value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : ''; }
function escape(text: string): string { return text.replace(/([\\[\]*_`<>])/g, '\\$1'); }
