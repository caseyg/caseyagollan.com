/** The homepage layout being tried out at /home/options/, not the homepage itself: a front page of Casey's own recent posts, and the Now page it points to. */
export const HOME_OPTIONS = [
	{ value: 'front', label: 'Front page', icon: '👋' },
	{ value: 'now', label: 'Now', icon: '📍' }
] as const;

export type HomeOption = (typeof HOME_OPTIONS)[number]['value'];
