import type { Meta, StoryObj } from '@storybook/sveltekit';
import SeriesCards from './SeriesCards.svelte';
import { SAMPLE_SERIES } from './tag-series-samples';

const lines = SAMPLE_SERIES.map(({ href, ...line }) => (line.draft ? line : { ...line, href }));
const meta = { title: 'Posts/SeriesCards', component: SeriesCards, args: { places: new Map([['draft:a1', 22], ['draft:a2', 57], ['draft:a3', 84]]) } } satisfies Meta<typeof SeriesCards>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The series at the top of /tags: part published, finished (no hill), and only drafts. */
export const Shelf: Story = {
	args: {
		series: [
			{ name: 'Leaving Squarespace', href: '/tags/leaving-squarespace/', summary: 'How this site came to be, one post at a time.', progress: { published: 2, total: 5 }, lines },
			{ name: 'meta', href: '/tags/meta/', progress: { published: 2, total: 2 }, lines: lines.filter((line) => !line.draft).map((line) => ({ ...line, depth: 0 })) },
			{ name: 'atmosphere', href: '/tags/atmosphere/', progress: { published: 0, total: 1 }, lines: lines.filter((line) => line.draft).slice(0, 1).map((line) => ({ ...line, depth: 0 })) }
		]
	}
};
/** Series Casey folded wait behind a button after the rest. */
export const Folded: Story = { args: { series: Shelf.args!.series!.slice(0, 1), more: Shelf.args!.series!.slice(1) } };
/** A long outline starts with its first lines; the rest unfold in the card. */
export const LongOutline: Story = {
	args: {
		series: [
			{ name: 'a-tag-with-a-very-long-name-that-has-to-wrap', href: '/tags/long/', progress: { published: 12, total: 12 }, lines: Array.from({ length: 12 }, (_, index) => ({ ref: `/2026/01/${index + 1}/part/`, title: `Part ${index + 1} of a course`, href: `/2026/01/${index + 1}/part/`, depth: 0 })) },
			...Shelf.args!.series!.slice(1)
		]
	}
};
/** No series: nothing at all. */
export const Empty: Story = { args: { series: [] } };
