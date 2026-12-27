import type { Meta, StoryObj } from '@storybook/sveltekit';
import SeriesSidebar from './SeriesSidebar.svelte';
import { lines } from './SeriesNav.stories';

const meta = { title: 'Posts/SeriesSidebar', component: SeriesSidebar } satisfies Meta<typeof SeriesSidebar>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The whole series beside the post, the post being read marked. */
export const Reading: Story = { args: { current: '/b/', series: [{ tag: 'Making a website', href: '/tags/making a website/', place: 2, count: 4, lines }] } };
