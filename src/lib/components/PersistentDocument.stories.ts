import type { Meta, StoryObj } from '@storybook/sveltekit';
import PersistentDocument from './PersistentDocument.svelte';

const meta = { title: 'Site/PersistentDocument', component: PersistentDocument, args: { content: 'Casey works at the intersection of research, operations, and creative technology.' } } satisfies Meta<typeof PersistentDocument>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Updating: Story = { args: { isUpdating: true } };
export const AnimatedEdit: Story = { args: { editEvent: { old_text: 'creative technology', new_text: 'poetic computation' } } };
/** For the owner: the pencil edits the text the bio starts from. */
export const Editable: Story = { args: { editable: true, onsave: async () => { await new Promise((done) => setTimeout(done, 300)); } } };
