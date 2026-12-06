/**
 * A saved thing as a card: what Casey's saves (Are.na, Raindrop, Readwise) and the site's own
 * pages are handed around as, by the owner's ⌘K search and the chat's `my_saves`.
 * Shared by the browser and the server.
 */

/** `quote` is a passage taken out of a page, such as a Readwise highlight. `arena` is Casey's Are.na. */
export type BlockKind = 'post' | 'book' | 'wiki' | 'arena' | 'raindrop' | 'link' | 'quote';

export interface Block {
	kind: BlockKind;
	/** Site pages are root-relative; others are absolute. */
	url: string;
	/** A quote's title is the page it comes from; its words are the excerpt. */
	title: string;
	/** A short line under the title: post type and date, a book's author, a link's host. */
	meta?: string;
	excerpt?: string;
	image?: string;
	/** An emoji that stands for it; defaults to the kind's. */
	icon?: string;
	/** What it is where it was saved: `raindrop:<id>` or `readwise:document|highlight|book:<id>`. */
	ref?: string;
}

/** Are.na's own kinds (`Channel · 12 blocks`, `Image · site.com`). */
export const ARENA_ICON: Record<string, string> = { channel: '✳️', image: '🖼️', link: '🔗', text: '📝', embed: '🎬', attachment: '📎' };
