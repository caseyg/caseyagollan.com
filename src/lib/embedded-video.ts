/** Videos on YouTube and Vimeo that posts show or link to, and the site's own copies of them. */

export interface EmbeddedVideo {
	site: 'youtube' | 'vimeo';
	id: string;
}

/** A copy the site keeps, as `src/lib/data/video-copies.json` lists it under `videoKey`. */
export interface VideoCopy {
	src: string;
	title: string;
	author: string;
	authorUrl: string;
}

/** The video a YouTube or Vimeo address is for: a watch page, a short link, or a player's address. */
export function embeddedVideo(address: string): EmbeddedVideo | undefined {
	const spelled = address.replace(/&amp;|&#x26;|&#38;/gi, '&').replace(/^\/\//, 'https://');
	if (!URL.canParse(spelled)) return undefined;
	const url = new URL(spelled);
	if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
	const host = url.hostname.replace(/^(www|m)\./, '');
	if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
		const id = host === 'youtu.be' ? url.pathname.slice(1) : url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/]+)/)?.[1];
		return id && /^[\w-]{11}$/.test(id) ? { site: 'youtube', id } : undefined;
	}
	const id = host === 'vimeo.com' ? url.pathname.match(/^\/(?:channels\/[^/]+\/|groups\/[^/]+\/videos\/)?(\d+)(?:\/|$)/)?.[1] : host === 'player.vimeo.com' ? url.pathname.match(/^\/video\/(\d+)\/?$/)?.[1] : undefined;
	return id ? { site: 'vimeo', id } : undefined;
}

export const videoKey = ({ site, id }: EmbeddedVideo) => `${site}:${id}`;

/** The address of the site's player for a video, as pages embed it. */
export const playerAddress = ({ site, id }: EmbeddedVideo) => (site === 'youtube' ? `https://www.youtube.com/embed/${id}` : `https://player.vimeo.com/video/${id}`);

/** The page a video is on. */
export const watchAddress = ({ site, id }: EmbeddedVideo) => (site === 'youtube' ? `https://www.youtube.com/watch?v=${id}` : `https://vimeo.com/${id}`);

/** Every YouTube and Vimeo video a text names, each once, in the order it names them. */
export function embeddedVideos(text: string | undefined): EmbeddedVideo[] {
	const found = new Map<string, EmbeddedVideo>();
	for (const [address] of text?.matchAll(/(?:https?:)?\/\/(?:www\.|m\.|player\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be|vimeo\.com)\/[^\s"'<>)\]\\]+/g) ?? []) {
		const video = embeddedVideo(address.replace(/[.,!?;:]+$/, ''));
		if (video) found.set(videoKey(video), video);
	}
	return [...found.values()];
}

/** The video a bookmark is of, unless the bookmark's own words name it too, and so show it themselves. */
export function bookmarkedVideo(post: { type?: string; bookmarkOf?: string; content?: string }): EmbeddedVideo | undefined {
	const video = post.type === 'bookmark' && post.bookmarkOf ? embeddedVideo(post.bookmarkOf) : undefined;
	return video && !embeddedVideos(post.content).some((named) => videoKey(named) === videoKey(video)) ? video : undefined;
}

/** Casey's own accounts. Copies of anyone else's are archived but not served. */
const OWN_ACCOUNTS = new Set(['https://vimeo.com/caseyagollan']);
export const isOwnVideo = ({ authorUrl }: Pick<VideoCopy, 'authorUrl'>) => OWN_ACCOUNTS.has(authorUrl);
