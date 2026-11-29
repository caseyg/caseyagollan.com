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
/** Notes or drawings selected: nothing to show or hide, only tags. */
export const TagsOnly: Story = { args: { details: undefined } };
/** A table opened with a pass has no tags. */
export const DetailsOnly: Story = { args: { ontags: undefined } };
