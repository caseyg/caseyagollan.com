import type { Meta, StoryObj } from '@storybook/sveltekit';
import TableViewBar from './TableViewBar.svelte';

/** A table's history and view, in the corner, apart from the tools. */
const meta = { title: 'Tables/TableViewBar', component: TableViewBar, args: { canUndo: true, canRedo: false, onundo: () => {}, onredo: () => {}, onfit: () => {} } } satisfies Meta<typeof TableViewBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Owner: Story = {};
export const NothingToUndo: Story = { args: { canUndo: false } };
/** Visitors can only fit the view; they pan and zoom on the canvas itself. */
export const Visitor: Story = { args: { onundo: undefined, onredo: undefined } };
