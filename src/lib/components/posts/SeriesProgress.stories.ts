import type { Meta, StoryObj } from '@storybook/sveltekit';
import SeriesProgress from './SeriesProgress.svelte';

const meta = { title: 'Posts/SeriesProgress', component: SeriesProgress, args: { progress: { published: 3, total: 5 } } } satisfies Meta<typeof SeriesProgress>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Partway: Story = {};
/** Dots alone, as in a chip. */
export const Compact: Story = { args: { compact: true } };
export const AllDrafts: Story = { args: { progress: { published: 0, total: 4 } } };
export const Long: Story = { args: { progress: { published: 9, total: 30 } } };
