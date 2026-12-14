import type { Meta, StoryObj } from '@storybook/sveltekit';
import Stars from './Stars.svelte';

/** A rating as stars, the number kept in the page as `p-rating`, `p-best` and `p-worst`. */
const meta = { title: 'Primitives/Stars', component: Stars, args: { rating: 4 } } satisfies Meta<typeof Stars>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Four: Story = {};
export const Full: Story = { args: { rating: 5 } };
export const One: Story = { args: { rating: 1 } };
/** A scale of ten, as some reviews use. */
export const OutOfTen: Story = { name: 'Out of ten', args: { rating: 7, best: 10 } };
