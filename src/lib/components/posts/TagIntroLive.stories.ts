import type { Meta, StoryObj } from '@storybook/sveltekit';
import TagIntroLive from './TagIntroLive.svelte';

const meta = { title: 'Posts/TagIntroLive', component: TagIntroLive } satisfies Meta<typeof TagIntroLive>;
export default meta;
type Story = StoryObj<typeof meta>;

const description = '<p>Broader term for exciting things happening with decentralization of technology.</p>';
const children = [
	{ name: 'indieweb', href: '/tags/indieweb/', count: 7 },
	{ name: 'atmosphere', drafts: 3 }
];
const demoTags = ['indieweb', 'atmosphere', 'micropub', 'webmention', 'otso', 'teaching'];

/** The owner's view: Edit opens the name, description, subtags, where it sits and hiding in place; Done keeps changes on the page. */
export const Owner: Story = { args: { name: 'distributed-web', description, children, demo: true, demoTags } };
export const OwnerNothingYet: Story = { args: { name: 'changelog', demo: true, demoTags } };
