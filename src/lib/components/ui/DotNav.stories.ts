import type { Meta, StoryObj } from '@storybook/sveltekit';
import DotNav from './DotNav.svelte';

const meta = { title: 'UI/DotNav', component: DotNav } satisfies Meta<typeof DotNav>;
export default meta;
type Story = StoryObj<typeof meta>;

const items = [
	{ key: 'a', label: 'Why I write in public', detail: 'last month', href: '#a', done: true },
	{ key: 'b', label: 'How I am writing', detail: '3 days ago', href: '#b', done: true, current: true },
	{ key: 'c', label: 'Notes on keeping a wiki', detail: 'WIP 46%' },
	{ key: 'd', label: 'What wikis are for', detail: 'WIP' }
];

/** A series: two published, the second being read, two drafts. */
export const Series: Story = { args: { items, label: 'Series #writing' } };
export const NoneDone: Story = { args: { items: items.map((item) => ({ ...item, done: false, current: false, href: undefined })), label: 'Series' } };
