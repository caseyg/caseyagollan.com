/** The homepage layout being tried out at /home/options/front, not the homepage itself: a front page of Casey's own recent posts. */
export const HOME_OPTIONS = [{ value: 'front', label: 'Front page', icon: '👋' }] as const;

export type HomeOption = (typeof HOME_OPTIONS)[number]['value'];
