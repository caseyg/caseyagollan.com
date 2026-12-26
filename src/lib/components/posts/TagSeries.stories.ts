import type { Meta, StoryObj } from '@storybook/sveltekit';
import TagSeries from './TagSeries.svelte';
import { SAMPLE_SERIES } from './tag-series-samples';

const meta = { title: 'Posts/TagSeries', component: TagSeries } satisfies Meta<typeof TagSeries>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A tag's outline as visitors see it: published posts and tags link, drafts show their working titles. */
export const PartlyPublished: Story = { args: { lines: SAMPLE_SERIES.map(({ href, ...line }) => (line.draft ? line : { ...line, href })) } };
/** A series not started: every line a working title. */
export const AllDrafts: Story = { args: { lines: SAMPLE_SERIES.filter((line) => line.draft).map((line) => ({ ...line, depth: 0, href: undefined })) } };
export const Flat: Story = { args: { lines: SAMPLE_SERIES.map((line) => ({ ...line, depth: 0 })) } };
export const LongTitles: Story = {
	args: { lines: [{ ref: 'draft:x', title: 'A very long working title that keeps going because the idea is not settled yet and may never be', depth: 0, draft: true }, ...SAMPLE_SERIES] }
};
export const Empty: Story = { args: { lines: [] } };
