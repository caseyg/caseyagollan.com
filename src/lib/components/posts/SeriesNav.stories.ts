import type { Meta, StoryObj } from '@storybook/sveltekit';
import SeriesNav from './SeriesNav.svelte';

const meta = { title: 'Posts/SeriesNav', component: SeriesNav } satisfies Meta<typeof SeriesNav>;
export default meta;
type Story = StoryObj<typeof meta>;

const base = { tag: 'Making a website', href: '/tags/making a website/', count: 6 };

/** In the middle of a series: the published posts before and after it. */
export const Middle: Story = { args: { series: [{ ...base, place: 2, previous: { title: 'Why I left Squarespace', href: '#' }, next: { title: 'Owning the words', href: '#' } }] } };
export const First: Story = { args: { series: [{ ...base, place: 1, next: { title: 'Owning the words', href: '#' } }] } };
export const Last: Story = { args: { series: [{ ...base, place: 3, previous: { title: 'Why I left Squarespace', href: '#' } }] } };
/** Alone so far: the rest are drafts. */
export const OnlyOnePublished: Story = { args: { series: [{ ...base, place: 1 }] } };
export const TwoSeries: Story = { args: { series: [Middle.args!.series![0], { tag: 'IndieWeb', href: '/tags/indieweb/', count: 12, place: 7, previous: { title: 'A very long title of the post before this one that wraps onto another line', href: '#' } }] } };
