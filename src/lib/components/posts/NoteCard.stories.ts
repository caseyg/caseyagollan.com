import type { Meta, StoryObj } from '@storybook/sveltekit';
import NoteCard from './NoteCard.svelte';
import { note, article, bookmark, reply, photo, reaction } from '$lib/storybook/fixtures';
const meta = { title: 'Posts/NoteCard', component: NoteCard, args: { post: note } } satisfies Meta<typeof NoteCard>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
/** Links out and counts in a footer under a line, where no meta line sits above the card. */
export const WithFooter: Story = { args: { counts: true } };
export const Reply: Story = { args: { post: reply } };
export const Photo: Story = { args: { post: photo } };
