import type { Meta, StoryObj } from '@storybook/sveltekit';
import PostCard from './PostCard.svelte';
import { note, article, bookmark, reply, photo, reaction, repost, unsavedLike } from '$lib/storybook/fixtures';
const meta = { title: 'Posts/PostCard', component: PostCard, args: { post: note } } satisfies Meta<typeof PostCard>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Note: Story = { args: { post: note } };
export const Article: Story = { args: { post: article } };
export const Bookmark: Story = { args: { post: bookmark } };
export const Reply: Story = { args: { post: reply } };
export const Photo: Story = { args: { post: photo } };
export const Like: Story = { args: { post: reaction } };
export const Repost: Story = { args: { post: repost } };
export const LikeWithoutSavedPost: Story = { args: { post: unsavedLike } };
/** An article with a picture in its metadata shows it as a thumbnail to the left, linked to the article. */
export const ArticleWithAPicture: Story = { name: 'Article with a picture', args: { post: { ...article, photo: [{ url: '/sisu.gif', alt: 'An animated illustration of Sisu' }] } } };
