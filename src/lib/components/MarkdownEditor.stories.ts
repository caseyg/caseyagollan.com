import type { Meta, StoryObj } from '@storybook/sveltekit';
import MarkdownEditor from './MarkdownEditor.svelte';
const meta = { title: 'Components/MarkdownEditor', component: MarkdownEditor, args: { label: 'Content', value: '## Heading\n\nA paragraph with **bold**, *italic* and a [link](https://example.com/).\n\n- One\n- Two\n\n> A quote' } } satisfies Meta<typeof MarkdownEditor>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { value: '' } };
export const Bare: Story = { args: { bare: true } };
/** Figures render as they do on the post, with the caption editable in place. They are written back as the same HTML. */
export const WithFigures: Story = {
	args: {
		value: '## Publishing\n\n<figure class="align-right narrow"><img src="/author-avatar.webp" alt="Casey\'s avatar"><figcaption>The composer opens <a href="/new/">straight into a note</a>.</figcaption></figure>\n\n- New post composer at `/new`, with every post type Quill offers.\n- Redesigned it around a single writing surface, like a social app\'s compose box.\n- Drafts are saved to a separate private GitHub repo.\n\nA paragraph that wraps beside the figure, the way it does on the published post.'
	}
};
/** A Markdown image on its own line shows as the image, with the same controls as a figure. Full width with no caption it is written back as `![alt](src)`; placed beside the text or captioned it becomes a `<figure>`. */
export const WithImage: Story = {
	args: {
		value: 'A paragraph before the image.\n\n![Casey in front of an ice cream cone sculpture](/author-avatar.webp)\n\nA paragraph after it.'
	}
};
/** Where a post has a main image, a right-click or a held finger on a picture offers "Use as main image", and the chosen one is marked. Its address is `mainImage`. */
export const WithMainImage: Story = {
	args: {
		mainImage: '/author-avatar.webp',
		value: 'A paragraph before the pictures.\n\n![Casey in front of an ice cream cone sculpture](/author-avatar.webp)\n\nA paragraph between them.\n\n<figure><img src="/sisu.gif" alt="Sisu"><figcaption>Another picture, not the main one.</figcaption></figure>\n\nA paragraph after them.'
	}
};
/** A picture that opens the post: with no room above it inside the editor, its controls sit on its top edge instead of being cut off. */
export const WithImageFirst: Story = {
	name: 'With image first',
	args: { bare: true, mainImage: '', value: '![Casey in front of an ice cream cone sculpture](/author-avatar.webp)\n\nA paragraph after it.' }
};
/** A quote of several paragraphs, with a heading, a rule and a list inside, shows as one quote. Enter on its empty last line leaves it; Backspace at its start unquotes the first line. */
export const WithLongQuote: Story = {
	args: {
		value: "Here's the \"Not AI\" system prompt I got back:\n\n> Based on the Wikipedia page about AI writing patterns, here's a system prompt:\n>\n> ---\n>\n> ## Writing Style Instructions\n>\n> **Be specific, not symbolic.** State facts directly without inflating their importance.\n>\n> - Promotional language (breathtaking, must-see, nestled)\n> - Em dashes where commas or parentheses would work better\n\nI mean, it's not _wrong_. But it is melodramatic!"
	}
};
/** Italics that run across a link are written back as one run, `*The [shelves](…), by year.*`. */
export const WithItalicLinks: Story = {
	args: {
		value: '*The [recently acquired shelves](https://caseyagollan.com/library?view=shelves), with books grouped by year.*'
	}
};
/** A post that writes italics two ways, `_being available_` and `*accompanied*`, opens here all the same. Editing one paragraph leaves the others exactly as the post has them. */
export const WithMixedMarks: Story = {
	args: {
		value: 'Sitting on a bench outside are "walkers", volunteers whose shift is just _being available_ to walk your cart home. \n\nEven if a business did decide to _pay somebody_ to walk you home, it  might just be...awkward?\n\nIt would be interesting to create a "social" software, where the only way to onboard is *accompanied*.'
	}
};
/** Words an AI wrote show in their own face. The sparkle button marks the selection, or unmarks it when all of it is marked; typing inside a run parts it round what is typed. */
export const WithAuthorship: Story = { args: { value: 'I wrote this sentence myself. <ai>This one was written by a model, with **bold** and a [link](https://example.com/) of its own.</ai> Then I carried on.\n\n<ai by="Claude">A whole paragraph of its words.</ai>' } };
/** Pictures and videos dropped on the text or pasted into it go in where they land, faded under a turning ring until the upload answers (here, after a moment, with a stand-in address). */
export const TakingPictures: Story = {
	name: 'Taking pictures',
	args: {
		bare: true,
		value: 'A paragraph before.\n\nDrop a picture between these paragraphs, or paste one where the cursor is.\n\nA paragraph after.',
		upload: (file: File) => new Promise<string>(resolve => setTimeout(() => resolve(file.type.startsWith('video/') ? '/story-clip.mp4' : '/author-avatar.webp'), 1500))
	}
};
