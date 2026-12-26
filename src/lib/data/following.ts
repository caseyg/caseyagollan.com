import REPOSITORY from './following.md?raw';

/**
 * The feeds Casey follows, as a Markdown list (`parseFollowing` in `$lib/socialspec`): the content
 * repository's pages/following/following.md when the build finds it, else this repository's copy.
 */
const committed = Object.values(import.meta.glob<string>('/content/pages/following/following.md', { query: '?raw', import: 'default', eager: true }))[0];

export const FOLLOWING_MARKDOWN: string = committed ?? REPOSITORY;
