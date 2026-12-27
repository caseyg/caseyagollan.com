import type { Meta, StoryObj } from '@storybook/sveltekit';
import type { PassageGroup } from '$lib/passages';
import PassageList from './PassageList.svelte';

const groups: PassageGroup[] = [
	{ href: '/2026/12/16/colors/', date: '2026-12-16', type: 'reply', passages: [{ text: '“line of purples”' }, { text: '(Which is a FEELING??)' }] },
	{ href: '/2026/12/16/liked/', date: '2026-12-16', type: 'like', from: 'A liked author with quite a long name', passages: [{ text: '“organic”' }, { text: '“Step one: Combine the wet ingredients. Next—”' }] },
	{ href: '/2026/12/06/fonts/', date: '2026-12-06', type: 'article', passages: [{ text: '"cognitive surrender"' }, { text: 'You could have used more of a spirit of lawbreaking.\n\nOne day you will be called on to break a big law.', block: true }, { text: '"a public URL isn’t permission to redistribute"', ai: 'Claude' }] },
	{ href: '/2025/11/29/moments/', date: '2025-11-29', type: 'reply', passages: [{ text: '""Moments""' }] }
];

const meta = { title: 'Posts/PassageList', component: PassageList, args: { groups } } satisfies Meta<typeof PassageList>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Several from one post, someone else's words, a blockquote, an AI's words, and two years. */
export const Default: Story = {};
export const Empty: Story = { args: { groups: [] } };
export const Phone: Story = { globals: { viewport: { value: 'mobile1' } } };
