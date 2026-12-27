import type { Meta, StoryObj } from '@storybook/sveltekit';
import SeriesShelf from './SeriesShelf.svelte';
import { SAMPLE_SERIES } from './tag-series-samples';

const meta = { title: 'Posts/SeriesShelf', component: SeriesShelf } satisfies Meta<typeof SeriesShelf>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The series under a tag, on its page: each unfolds to its outline with the chevron; the name goes to its page. */
export const Shelf: Story = {
	args: {
		series: [
			{ name: 'Leaving Squarespace', href: '/tags/leaving-squarespace/', summary: 'How this site came to be, one post at a time.', progress: { published: 3, total: 5 }, lines: SAMPLE_SERIES },
			{ name: 'Tools for thought', href: '/tags/tools-for-thought/', summary: 'A reading course in eight parts.', progress: { published: 2, total: 8 }, lines: SAMPLE_SERIES.slice(0, 2) },
			{ name: 'changelog', href: '/tags/changelog/', progress: { published: 0, total: 2 }, lines: SAMPLE_SERIES.filter((line) => line.draft).slice(0, 2) }
		]
	}
};
/** No series: nothing at all. */
export const Empty: Story = { args: { series: [] } };
