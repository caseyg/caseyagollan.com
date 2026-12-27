/**
 * The part of the Following list Casey writes by hand, in Markdown (`parseFollowing` in
 * `$lib/socialspec`): the content repository's pages/following/following.md, or nothing.
 */
export const FOLLOWING_MARKDOWN: string = Object.values(import.meta.glob<string>('/content/pages/following/following.md', { query: '?raw', import: 'default', eager: true }))[0] ?? '';
