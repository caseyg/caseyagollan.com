/** How large the site's uploads can be, for the editors that send them and the endpoints that take them. */

const MiB = 1024 * 1024;

/** A picture or recording, sent in one request and held in memory while it is checked. */
export const MAX_MEDIA_BYTES = 25 * MiB;
/** A video sent in one request, which Cloudflare refuses over 100 MB before the site sees it. */
export const MAX_VIDEO_BYTES = 95 * MiB;
/** A video sent in pieces. */
export const MAX_LARGE_VIDEO_BYTES = 5 * 1024 * MiB;
/** Each piece but the last is exactly this long, since R2 joins only pieces of one size (5 MiB or more, 10,000 at most). */
export const PIECE_BYTES = 10 * MiB;

export const pieceCount = (size: number) => Math.ceil(size / PIECE_BYTES);

/** A size as people read it: "812 MB", "1.4 GB". */
export function fileSize(bytes: number): string {
	const mb = bytes / MiB;
	if (mb >= 1024) return `${(mb / 1024).toFixed(1).replace(/\.0$/, '')} GB`;
	return `${mb >= 1 || !bytes ? Math.round(mb) : mb.toFixed(1)} MB`;
}
