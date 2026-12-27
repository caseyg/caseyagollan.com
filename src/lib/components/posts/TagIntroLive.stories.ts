import type { Meta, StoryObj } from '@storybook/sveltekit';
import TagIntroLive from './TagIntroLive.svelte';
import { SAMPLE_CANDIDATES, SAMPLE_SERIES } from './tag-series-samples';

const meta = { title: 'Posts/TagIntroLive', component: TagIntroLive } satisfies Meta<typeof TagIntroLive>;
export default meta;
type Story = StoryObj<typeof meta>;

const description = '<p>Broader term for exciting things happening with decentralization of technology.</p>';
const children = [
	{ name: 'indieweb', href: '/tags/indieweb/', count: 7 },
	{ name: 'atmosphere', drafts: 3 }
];
const demoTags = ['indieweb', 'atmosphere', 'micropub', 'webmention', 'otso', 'teaching'];

/** The owner's view: Edit opens one editor for the name, description, subtags and outline, with where it sits and hiding under More; Done keeps changes on the page. */
export const Owner: Story = { args: { name: 'distributed-web', description, children, demo: true, demoTags } };
export const OwnerNothingYet: Story = { args: { name: 'changelog', demo: true, demoTags } };
/** A series: its outline is arranged in the same editor, and saved by the same Done. */
export const OwnerWithOutline: Story = { args: { name: 'Making a website', description, children, lines: SAMPLE_SERIES, demo: true, demoTags, demoParent: 'indieweb', demoCandidates: SAMPLE_CANDIDATES, demoOthers: [{ ref: '/tags/otso/', title: '#otso', href: '/tags/otso/', kind: 'tag' }, { ref: '/2026/12/06/stealing-fonts/', title: 'Stealing fonts from AI labs', href: '/2026/12/06/stealing-fonts/', kind: 'post' }] } };
