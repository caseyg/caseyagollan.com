import type { Meta, StoryObj } from '@storybook/sveltekit';
import TagOutline from './TagOutline.svelte';

const meta = { title: 'Posts/TagOutline', component: TagOutline } satisfies Meta<typeof TagOutline>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Nested: Story = {
	args: {
		tags: [
			{ name: 'IndieWeb', href: '/tags/indieweb/', count: 42, depth: 0, summary: 'Building my own corner of the web.' },
			{ name: 'Micropub', href: '/tags/micropub/', count: 9, depth: 1 },
			{ name: 'Webmention', href: '/tags/webmention/', count: 6, depth: 1, summary: 'Replies, likes and reposts that come back from elsewhere.' },
			{ name: 'Bridgy', href: '/tags/bridgy/', count: 2, depth: 2 },
			{ name: 'Teaching', href: '/tags/teaching/', count: 18, depth: 0 },
			{ name: 'readinggroup', href: '/tags/readinggroup/', count: 5, depth: 1 }
		]
	}
};
export const Flat: Story = { args: { tags: Nested.args!.tags!.map((tag) => ({ ...tag, depth: 0 })) } };
