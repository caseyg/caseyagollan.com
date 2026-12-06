import type { Meta, StoryObj } from '@storybook/sveltekit';
import PostInteractions from './PostInteractions.svelte';
const meta = {
	title: 'Posts/PostInteractions',
	component: PostInteractions,
	args: { url: '/2026/12/05/a-note/', syndication: ['https://bsky.app/profile/caseyagollan.com/post/3abc', 'https://social.coop/@caseyg/1'], counts: { like: 2, repost: 1, reply: 3 } }
} satisfies Meta<typeof PostInteractions>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const CountsOnly: Story = { args: { syndication: [] } };
