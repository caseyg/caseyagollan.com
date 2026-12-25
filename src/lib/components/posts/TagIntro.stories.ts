import type { Meta, StoryObj } from '@storybook/sveltekit';
import TagIntro from './TagIntro.svelte';

const meta = { title: 'Posts/TagIntro', component: TagIntro } satisfies Meta<typeof TagIntro>;
export default meta;
type Story = StoryObj<typeof meta>;

const description = '<p>Building my own corner of the web: <a href="/posts/">posts</a> that live here first and go out to <em>Bluesky</em> and Mastodon after.</p>';
const children = [{ name: 'Micropub', href: '/tags/micropub/', count: 12 }, { name: 'Webmention', href: '/tags/webmention/', count: 7 }, { name: 'POSSE', href: '/tags/posse/', count: 1 }];

export const DescriptionAndChildren: Story = { args: { description, children } };
export const DescriptionOnly: Story = { args: { description } };
export const ChildrenOnly: Story = { args: { children } };
export const LongDescription: Story = { args: { description: description.repeat(4) + '<ul><li>One</li><li>Two</li></ul>', children } };
