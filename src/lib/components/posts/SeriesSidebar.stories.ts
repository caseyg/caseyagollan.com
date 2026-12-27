import type { Meta, StoryObj } from '@storybook/sveltekit';
import SeriesSidebar from './SeriesSidebar.svelte';
import { lines, TwoSeries } from './SeriesNav.stories';

const meta = { title: 'Posts/SeriesSidebar', component: SeriesSidebar } satisfies Meta<typeof SeriesSidebar>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The whole series beside the post, the post being read marked. */
export const Reading: Story = { args: { current: '/b/', series: [{ tag: 'Making a website', href: '/tags/making a website/', here: '/b/in/making%20a%20website/', place: 2, count: 4, lines }] } };
/** In two series, at the post's own address: neither is chosen. */
export const TwoSeriesNoneChosen: Story = { args: { current: '/b/', series: TwoSeries.args!.series! } };
/** The same post read inside one of them. */
export const InOneOfTwo: Story = { args: { current: '/b/', context: 'making a website', series: TwoSeries.args!.series! } };
