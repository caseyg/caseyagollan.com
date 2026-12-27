import type { Meta, StoryObj } from '@storybook/sveltekit';
import PassagesLive from './PassagesLive.svelte';

const meta = {
	title: 'Posts/PassagesLive',
	component: PassagesLive,
	args: {
		kind: 'questions',
		first: [
			{ href: '/2026/12/16/pickles/', date: '2026-12-16', type: 'note', passages: [{ text: 'Is pickle-forward pasta salad a thing for everyone or just me?' }] },
			{ href: '/2026/12/15/liked/', date: '2026-12-15', type: 'like', from: 'Someone Else', passages: [{ text: '“Alexa, what’s the weather?”' }] }
		]
	}
} satisfies Meta<typeof PassagesLive>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
/** Quotes and scarequotes lead to one another. */
export const Quotes: Story = { args: { kind: 'quotes' } };
