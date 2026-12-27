import type { Meta, StoryObj } from '@storybook/sveltekit';
import ProgressDots from './ProgressDots.svelte';

const meta = { title: 'Primitives/ProgressDots', component: ProgressDots, args: { value: 3, total: 5, label: '3 of 5 published' } } satisfies Meta<typeof ProgressDots>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Partway: Story = {};
export const NoneYet: Story = { args: { value: 0, total: 4, label: '0 of 4 published' } };
export const Done: Story = { args: { value: 6, total: 6, label: '6 of 6 published' } };
/** Past a dozen, each dot stands for a share: 9 of 30 fills 4 of 12. */
export const Long: Story = { args: { value: 9, total: 30, label: '9 of 30 published' } };
