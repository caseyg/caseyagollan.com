import type { Meta, StoryObj } from '@storybook/sveltekit';
import PhotoTile from './PhotoTile.svelte';

const meta = {
	title: 'Posts/PhotoTile',
	component: PhotoTile,
	args: { photo: { url: '/sisu.gif', alt: 'Sisu, an animated illustration' }, href: '/2026/01/10/storybook-photo/', dateKey: '2026-01-10' },
	parameters: { layout: 'padded' }
} satisfies Meta<typeof PhotoTile>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Single: Story = {};
/** A post with several photos shows how many. */
export const Several: Story = { args: { count: 4 } };
/** Without alt text the link still names the photo by its date. */
export const NoAlt: Story = { args: { photo: { url: '/author-avatar.webp' } } };
/** A photo whose size is known holds its shape before it loads, so the grid around it doesn't move. */
export const SizeKnown: Story = { args: { photo: { url: '/sisu.gif', alt: 'Sisu, an animated illustration', width: 1000, height: 563 } } };
/** A video by its saved still, marked with a play sign. */
export const VideoWithStill: Story = { args: { video: true, photo: { url: '/sisu.gif', alt: 'Sisu, moving', width: 1000, height: 563 } } };
/** From a post Casey liked or shared: whose it is shows beside the date on hover. */
export const SomeoneElses: Story = { args: { by: 'A person with quite a long display name' } };
/** A video with a timelens: moving the cursor or dragging a finger across the tile goes through the film. */
export const VideoWithTimelens: Story = { args: { video: true, timeline: 'dfa2dd6bf3c2c7ff', photo: { url: '/sisu.gif', alt: 'Sisu, moving', width: 1000, height: 563 } } };
