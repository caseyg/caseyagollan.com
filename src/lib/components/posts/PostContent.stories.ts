import type { Meta, StoryObj } from '@storybook/sveltekit';
import PostContent from './PostContent.svelte';

const meta = { title: 'Posts/PostContent', component: PostContent, args: { content: '## A heading\n\nA paragraph with **bold**, *italic*, and a [link](https://example.com).\n\n- One idea\n- Another idea\n\n> A quotation' } } satisfies Meta<typeof PostContent>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Markdown: Story = {};
export const PlainText: Story = { args: { format: 'text', content: 'Plain text with <angle brackets> & symbols.' } };
export const Html: Story = { args: { format: 'html', content: '<p>Some <strong>HTML</strong> content.</p>' } };
/** Words an AI wrote are wrapped in `<ai>`: a few words in a line, or whole paragraphs and lists. They are set in iA Writer Duo, in a quieter ink. */
export const Authorship: Story = { args: { content: '## Who wrote what\n\nI wrote this sentence myself, and I mean it. <ai by="Claude">This one was written by a model, with **bold**, *italics* and a [link](https://example.com) of its own.</ai> Then I picked the thought back up in my own words.\n\n<ai by="Claude">\n\nA whole paragraph can be the model\'s too. It sits in the same measure as the rest, but nobody would take it for mine.\n\n- A list it made\n- With a second item\n\n</ai>\n\nAnd the last word is mine.' } };
/** A passage that opens with a list carries its maker's mark on the first item. */
export const AuthorshipListFirst: Story = { args: { content: 'I asked for ideas.\n\n<ai by="Claude">\n\n- The first idea\n- The second idea\n\nAnd why they fit.\n\n</ai>\n\nI kept one.' } };
/** A mark that names its model is set in that model's face and tint; any other AI gets the general one. See Foundations/Tokens "Authorship". */
export const AuthorshipByModel: Story = { args: { content: 'I asked five models the same question, and wrote this line myself.\n\n<ai by="Claude">Claude answered in a paragraph like this one, with a [link](https://example.com) and some *emphasis*.</ai>\n\n<ai by="ChatGPT">ChatGPT answered in a paragraph like this one, with a [link](https://example.com) and some *emphasis*.</ai>\n\n<ai by="Gemini">Gemini answered in a paragraph like this one, with a [link](https://example.com) and some *emphasis*.</ai>\n\n<ai by="GLM">GLM answered in a paragraph like this one, with a [link](https://example.com) and some *emphasis*.</ai>\n\n<ai by="DeepSeek">DeepSeek answered in a paragraph like this one, with a [link](https://example.com) and some *emphasis*.</ai>\n\n<ai by="Mistral">A model without a look of its own answered like this.</ai>\n\nThen I wrote the conclusion.' } };
