import type { Meta, StoryObj } from '@storybook/sveltekit';
import TagIntro from './TagIntro.svelte';

const meta = { title: 'Posts/TagIntro', component: TagIntro } satisfies Meta<typeof TagIntro>;
export default meta;
type Story = StoryObj<typeof meta>;

const description = '<p>Building my own corner of the web: <a href="/posts/">posts</a> that live here first and go out to <em>Bluesky</em> and Mastodon after.</p>';
const children = [
	{ name: 'Micropub', href: '/tags/micropub/', count: 12 },
	{ name: 'Webmention', href: '/tags/webmention/', count: 7 },
	{ name: 'POSSE', href: '/tags/posse/', count: 1 },
	{ name: 'Bridgy', drafts: 1 }
];

export const DescriptionAndChildren: Story = { args: { name: 'IndieWeb', description, children } };
export const DescriptionOnly: Story = { args: { name: 'IndieWeb', description } };
export const ChildrenOnly: Story = { args: { name: 'IndieWeb', children } };
export const NameOnly: Story = { args: { name: 'changelog' } };
export const LongDescription: Story = { args: { name: 'IndieWeb', description: description.repeat(4) + '<ul><li>One</li><li>Two</li></ul>', children } };
/** A series' own page: "Series" and how far it has come above its name. */
export const Series: Story = { args: { name: 'Leaving Squarespace', description: '<p>How this site came to be, one post at a time.</p>', series: { published: 3, total: 5 } } };
/** Series among the tags under this one stand apart, first, with their progress. */
export const SeriesAmongChildren: Story = { args: { name: 'IndieWeb', description, children: [{ name: 'Leaving Squarespace', href: '/tags/leaving-squarespace/', count: 3, series: { published: 3, total: 5 } }, ...children] } };
