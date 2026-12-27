import type { Meta, StoryObj } from '@storybook/sveltekit';
import SeriesNav from './SeriesNav.svelte';
import type { OutlineLine } from '$lib/tag-outline';

const meta = { title: 'Posts/SeriesNav', component: SeriesNav } satisfies Meta<typeof SeriesNav>;
export default meta;
type Story = StoryObj<typeof meta>;

export const lines: OutlineLine[] = [
	{ ref: '/a/', title: 'Why I left Squarespace', href: '/a/', depth: 0 },
	{ ref: '/b/', title: 'Owning the words', href: '/b/', depth: 0 },
	{ ref: '/c/', title: 'Feeds, again', href: '/c/', depth: 1 },
	{ ref: 'draft:d', title: 'What I miss', depth: 0, draft: true }
];
const base = { tag: 'Making a website', href: '/tags/making a website/', count: 4, lines, here: '/b/' };

/** In the middle of a series: the published posts before and after it. */
export const Middle: Story = { args: { series: [{ ...base, place: 2, previous: { title: 'Why I left Squarespace', href: '/a/' }, next: { title: 'Feeds, again', href: '/c/' } }] } };
export const First: Story = { args: { series: [{ ...base, place: 1, next: { title: 'Owning the words', href: '/b/' } }] } };
export const Last: Story = { args: { series: [{ ...base, place: 3, previous: { title: 'Owning the words', href: '/b/' } }] } };
/** Alone so far: the rest are drafts. */
export const OnlyOnePublished: Story = { args: { series: [{ ...base, place: 1 }] } };
export const TwoSeries: Story = { args: { series: [{ ...Middle.args!.series![0], here: '/b/in/making%20a%20website/' }, { tag: 'IndieWeb', href: '/tags/indieweb/', here: '/b/in/indieweb/', count: 12, place: 7, lines, previous: { title: 'A very long title of the post before this one that wraps onto another line', href: '#' } }] } };
/** The one line above the post. */
export const Mini: Story = { args: { size: 'mini', series: Middle.args!.series! } };
/** Read inside one of its two series: that one alone, with the way out and to the other. */
export const InOneOfTwo: Story = { args: { permalink: '/b/', context: 'making a website', series: TwoSeries.args!.series! } };
export const MiniInOneOfTwo: Story = { args: { ...InOneOfTwo.args!, size: 'mini' } };
