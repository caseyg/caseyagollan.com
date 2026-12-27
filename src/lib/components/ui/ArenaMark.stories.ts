import type { Meta, StoryObj } from '@storybook/sveltekit';
import ArenaMark from './ArenaMark.svelte';
const meta = { title: 'Primitives/ArenaMark', component: ArenaMark } satisfies Meta<typeof ArenaMark>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
