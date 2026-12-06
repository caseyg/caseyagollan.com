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
/** In a short list beside other things, as on the homepage: the picture is a thumbnail beside the words and the summary is three lines. */
export const CompactArticle: Story = { name: 'Compact article with a picture', args: { compact: true, post: { ...article, photo: [{ url: '/sisu.gif', alt: 'An animated illustration of Sisu' }] } } };
/** A compact note's pictures are thumbnails in a row. */
export const CompactNote: Story = { name: 'Compact note with pictures', args: { compact: true, post: { ...note, photo: [{ url: '/sisu.gif', alt: 'Sisu' }, { url: '/author-avatar.webp', alt: 'Casey Gollan' }] } } };
/** The one post a page leads with, as the homepage does its newest article. */
export const FeaturedArticle: Story = { name: 'Featured article', args: { featured: true, post: { ...article, photo: [{ url: '/sisu.gif', alt: 'An animated illustration of Sisu' }] } } };
// On a phone the text keeps the card's whole width and the picture sits at the right, beside the title.
export const FeaturedArticleOnAPhone: Story = { name: 'Featured article on a phone', globals: { viewport: { value: 'mobile1' } }, args: { featured: true, post: { ...article, photo: [{ url: '/sisu.gif', alt: 'An animated illustration of Sisu' }] } } };
