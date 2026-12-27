import type { Meta, StoryObj } from '@storybook/sveltekit';
import PostCard from './PostCard.svelte';
import { note, article, bookmark, reply, photo, reaction, repost, unsavedLike, widePicture, tallPicture, unmeasuredPicture, postTypeExamples as types } from '$lib/storybook/fixtures';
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
/** A wide main image goes across the card, under the metadata bar and above the title, where it can be read. */
export const ArticleWithAWidePicture: Story = { name: 'Article with a wide picture', args: { post: { ...article, photo: [widePicture] } } };
/** A tall main image stays beside the title and text. */
export const ArticleWithATallPicture: Story = { name: 'Article with a tall picture', args: { post: { ...article, photo: [tallPicture] } } };
/** A picture that came without its size is placed once the browser has it. */
export const ArticleWithAnUnmeasuredPicture: Story = { name: 'Article with an unmeasured wide picture', args: { post: { ...article, photo: [unmeasuredPicture] } } };
export const FeaturedArticleWithAWidePicture: Story = { name: 'Featured article with a wide picture', args: { featured: true, post: { ...article, photo: [widePicture] } } };
/** The lead article's picture beside its large title is larger than a feed's thumbnail. */
export const FeaturedArticleWithATallPicture: Story = { name: 'Featured article with a tall picture', args: { featured: true, post: { ...article, photo: [tallPicture] } } };
export const CompactArticleWithAWidePicture: Story = { name: 'Compact article with a wide picture', args: { compact: true, post: { ...article, photo: [widePicture] } } };
export const WidePictureOnAPhone: Story = { name: 'Article with a wide picture on a phone', globals: { viewport: { value: 'mobile1' } }, args: { post: { ...article, photo: [widePicture] } } };
/** A post with words an AI wrote carries its AI label on its card, in every list. */
const someAi = { ...article, content: 'Mine, mostly. <ai by="Claude Fable 5.2">And one sentence of its own.</ai> Then mine again, for a good while longer than that.' };
export const ArticleWithAnAiLabel: Story = { name: 'Article with an AI label', args: { post: someAi } };
export const FeaturedArticleWithAnAiLabel: Story = { name: 'Featured article with an AI label', args: { featured: true, post: someAi } };
export const CompactArticleWithAnAiLabel: Story = { name: 'Compact article with an AI label', args: { compact: true, post: { ...someAi, properties: { 'ai-attribution': ['AIA PAI Nc Hin R Claude Fable 5.2 v1.0'] } } } };
export const NoteWithAnAiLabel: Story = { name: 'Note with an AI label', args: { post: { ...note, content: someAi.content } } };
/** Labelled with what it is about (`ai-about`), each label leading to the posts about the same. */
export const ArticleAboutAlgorithmicArt: Story = { name: 'Article about algorithmic art', args: { post: { ...article, properties: { 'ai-about': ['AI', 'Algorithmic art'] } } } };
/** The structured post types in a feed: their details (`PostFacts`) under the meta line, then their words. */
export const Event: Story = { args: { post: types.event } };
export const RSVP: Story = { args: { post: types.rsvp } };
export const Checkin: Story = { args: { post: types.checkin } };
export const Venue: Story = { args: { post: types.venue } };
export const Read: Story = { args: { post: types.read } };
export const Review: Story = { args: { post: types.review } };
export const Recipe: Story = { args: { post: types.recipe } };
export const Itinerary: Story = { args: { post: types.itinerary } };
export const Exercise: Story = { args: { post: types.exercise } };
export const Collection: Story = { args: { post: types.collection } };
export const Issue: Story = { args: { post: types.issue } };
export const Audio: Story = { args: { post: types.audio } };
