/**
 * Homepage layouts being tried out at /home/options/, none of them the homepage itself.
 * Each brings in Casey's own recent posts (notes and articles) a different way.
 */
export const HOME_OPTIONS = [
	{ value: 'strip', label: 'Latest row', icon: '1️⃣' },
	{ value: 'pane', label: 'Latest beside the graph', icon: '2️⃣' },
	{ value: 'feed', label: 'Hello, then the feed', icon: '3️⃣' },
	{ value: 'columns', label: 'Two columns', icon: '4️⃣' },
	{ value: 'front', label: 'Front page', icon: '5️⃣' },
	{ value: 'index', label: 'Index', icon: '6️⃣' },
	{ value: 'about', label: 'About page', icon: '👋' },
	{ value: 'now', label: 'Now page', icon: '📍' }
] as const;

export type HomeOption = (typeof HOME_OPTIONS)[number]['value'];

/** One post as a homepage list shows it: a title or its first words, and a day. */
export interface LatestLine {
	href: string;
	type: 'note' | 'article';
	title?: string;
	text: string;
	date: string;
	day: string;
	picture?: { url: string; alt?: string };
}
