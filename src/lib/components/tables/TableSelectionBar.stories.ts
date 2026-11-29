import type { Meta, StoryObj } from '@storybook/sveltekit';
import TableSelectionBar from './TableSelectionBar.svelte';

/** What can be done to the things selected; it sits just above the tools while there is a selection. */
const meta = { title: 'Tables/TableSelectionBar', component: TableSelectionBar, args: { details: 'shown', ondetails: () => {}, ontags: () => {} } } satisfies Meta<typeof TableSelectionBar>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Blocks selected: Details shows or hides their source line and kind tile, for everyone. */
export const BlocksSelected: Story = {};
export const DetailsHidden: Story = { args: { details: 'hidden' } };
export const TagPanelOpen: Story = { args: { tagging: true } };
/** One picture selected: Crop takes up tldraw's crop tool on it, and stays pressed while it is being cropped. */
export const PictureSelected: Story = { args: { crop: 'off', oncrop: () => {} } };
export const Cropping: Story = { args: { crop: 'on', oncrop: () => {} } };
/** A picture set down from this device has no details to show or hide. */
export const DevicePicture: Story = { args: { details: undefined, crop: 'off', oncrop: () => {} } };
/** An area selected, or something inside one: how the area sets out what it holds. Freeform leaves things where they are put; Horizontal and Vertical stack them in a line. */
export const AreaSelected: Story = { args: { details: undefined, area: 'free', onarea: () => {} } };
export const AreaStackedInARow: Story = { args: { details: undefined, area: 'row', onarea: () => {} } };
/** A block inside a vertical area: the area's layout beside the block's own controls. */
export const BlockInAnArea: Story = { args: { area: 'column', onarea: () => {} } };
/** Areas with different layouts selected together: none is pressed. */
export const AreasMixed: Story = { args: { details: undefined, area: 'mixed', onarea: () => {} } };
/** Notes or drawings selected: nothing to show or hide, only tags. */
export const TagsOnly: Story = { args: { details: undefined } };
/** A table opened with a pass has no tags. */
export const DetailsOnly: Story = { args: { ontags: undefined } };
