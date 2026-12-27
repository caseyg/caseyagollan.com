import type { Meta, StoryObj } from '@storybook/sveltekit';
import SourceLinks from './SourceLinks.svelte';
import { socialSource } from '$lib/social-card';
const sources = (...urls: string[]) => urls.map((url) => socialSource(url, 'u-syndication'));
const meta = {
	title: 'Posts/SourceLinks',
	component: SourceLinks,
	args: { sources: sources('https://www.are.na/block/53656905') }
} satisfies Meta<typeof SourceLinks>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Arena: Story = {};
export const EveryMark: Story = { args: { sources: sources('https://bsky.app/profile/caseyagollan.com/post/3abc', 'https://social.coop/@caseyg/1', 'https://www.are.na/block/53656905', 'https://example.com/a-copy') } };
