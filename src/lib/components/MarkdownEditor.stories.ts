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
/** Pictures in a row, each with a caption, between paragraphs: from the post on stealing fonts. */
export const WithPicturesInARow: Story = {
	name: 'With pictures in a row',
	args: { bare: true, mainImage: '', value: "\n<figure><img src=\"https://files.caseyagollan.com/publishing/2026/12/4b295f67-baf7-4aaa-9e95-7f38484c5668.png\" alt=\"Collages by Grant Custer\"><figcaption><a href=\"https://collages.grantcuster.com/\">Collages</a> by Grant Custer</figcaption></figure>\n\nI mean, wow! I can really FEEL it. Do you know what I mean? It's not surprising in a time of flatness that to create something so vivid essentially requires creating your own [tabletop computer](https://tabletop.grantcuster.com/) from scratch. Technologies have (unstated) politics, and some of those politics in 2026 are things like: flattening, standardization, obfuscation.\n\nI like the way that iA Writer implements what they call \"[*Authorship in Times of Artificial Intelligence*](https://ia.net/topics/ia-writer-7)\". They were really early to addressing the problem that is now known ubiquitously as \"[Slop](https://en.wikipedia.org/wiki/AI_slop)\", having launched the feature in November 2023.\n\n<figure><img src=\"https://files.caseyagollan.com/publishing/2026/12/146393f8-7c01-47de-97a0-6ad1d845b101.png\" alt=\"Two screenshots showing copy-and-pasting AI-generated text into IA Writer.\"><figcaption>Two screenshots showing copy-and-pasting AI-generated text into <a href=\"https://ia.net/topics/ia-writer-7\">IA Writer</a>.</figcaption></figure>\n\n<figure><img src=\"https://files.caseyagollan.com/publishing/2026/12/1bbd2fc9-cb83-49fd-a6b2-6d23c973b6c6.png\" alt=\"Help for iA Writer's Authorship feature\"><figcaption>Help for iA Writer's <a href=\"https://ia.net/writer/support/editor/authorship?platform=mac\">Authorship feature</a></figcaption></figure>\n" }
};
/** Two pictures in a row that end the post. Enter on a selected picture, or in its caption, starts a new line below it. */
export const WithPicturesLast: Story = {
	name: 'With pictures last',
	args: { bare: true, mainImage: '', value: 'A paragraph before the pictures.\n\n![Casey in front of an ice cream cone sculpture](/author-avatar.webp)\n\n<figure><img src="/sisu.gif" alt="Sisu"><figcaption>A cairn.</figcaption></figure>' }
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
/** One AI's words over several paragraphs and list items are one passage, under one maker's mark. */
export const WithAnAiPassage: Story = { name: 'With an AI passage', args: { value: 'I wrote this sentence myself.\n\n<ai by="Claude">\n\n## Open questions\n\n- Does a visual **imply** a judgement?\n- Is a circle better than an axis?\n\nA closing paragraph.\n\n</ai>\n\nAnd the last word is mine.' } };
/** Pasting a passage asks whether an AI wrote it, with the provider and model; this post's AI attribution was written by hand, so it asks about that too. */
export const Pasting: Story = { args: { attribution: 'AIA Ph Se Hin R Claude v1.0', value: 'I wrote this sentence myself, and it goes on for a good while. ' } };
/** Pictures and videos dropped on the text or pasted into it go in where they land, faded under a turning ring until the upload answers (here, after a moment, with a stand-in address). */
export const TakingPictures: Story = {
	name: 'Taking pictures',
	args: {
		bare: true,
		value: 'A paragraph before.\n\nDrop a picture between these paragraphs, or paste one where the cursor is.\n\nA paragraph after.',
		upload: (file: File) => new Promise<string>(resolve => setTimeout(() => resolve(file.type.startsWith('video/') ? '/story-clip.mp4' : '/author-avatar.webp'), 1500))
	}
};
/** A YouTube or Vimeo address on a line of its own shows as its player, with its timeline where the site has one. Paste another on the empty line, or type it and press Enter. It is written back as the same line. */
export const WithVideoEmbeds: Story = {
	name: 'With video embeds',
	args: { bare: true, value: 'A paragraph before.\n\nhttps://www.youtube.com/watch?v=qFvdKk6u3Ao\n\nA link in a sentence, https://vimeo.com/3514904, stays a link here.\n\nhttps://vimeo.com/3514904\n\nA paragraph after.' }
};
