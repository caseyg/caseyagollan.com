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

/** Tags only drafts carry have no page yet: named, with their drafts (counted from everywhere for the owner), or nothing. */
export const DraftOnlyTags: Story = {
	args: {
		tags: [
			{ name: 'technology', key: 'technology', href: '/tags/technology/', count: 10, depth: 0 },
			{ name: 'calm-technology', key: 'calm-technology', count: 0, drafts: 1, depth: 1 },
			{ name: 'ai', key: 'ai', href: '/tags/ai/', count: 3, depth: 1, summary: 'not a real term but a timely umbrella' },
			{ name: 'someday', key: 'someday', count: 0, depth: 0 }
		]
	}
};

/** A tag whose page holds a series counts its published pieces of all of them. */
export const WithSeries: Story = {
	args: {
		tags: [
			{ name: 'IndieWeb', href: '/tags/indieweb/', count: 42, depth: 0 },
			{ name: 'Leaving Squarespace', href: '/tags/leaving-squarespace/', count: 3, depth: 1, series: { published: 3, total: 5 } },
			{ name: 'Micropub', href: '/tags/micropub/', count: 9, depth: 1 }
		]
	}
};
