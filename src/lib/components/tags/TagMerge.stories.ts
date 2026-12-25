import type { Meta, StoryObj } from '@storybook/svelte';
import TagMerge from './TagMerge.svelte';

const meta = { title: 'Site/TagMerge', component: TagMerge, args: { oninto: () => {}, onmerge: () => {}, oncancel: () => {} } } satisfies Meta<typeof TagMerge>;
export default meta;
type Story = StoryObj<typeof meta>;

const tags = [
	{ key: 'indieweb', name: 'IndieWeb', use: { posts: 19, drafts: 1 } },
	{ key: 'indiewebcamp', name: 'IndieWebCamp', use: { posts: 3, drafts: 0 } },
	{ key: 'iwc', name: 'iwc', use: { posts: 0, drafts: 2 } }
];

export const ThreeTags: Story = { args: { tags, into: 'indieweb' } };
export const IntoTheSmaller: Story = { args: { tags: tags.slice(0, 2), into: 'indiewebcamp' } };
