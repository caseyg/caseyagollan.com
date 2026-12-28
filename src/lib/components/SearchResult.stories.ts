import type { Meta, StoryObj } from '@storybook/sveltekit';
import type { FoundPage } from '$lib/search-passages';
import SearchResult from './SearchResult.svelte';

const filler = 'It is the kind of thing nobody asks for until they have seen it once, and then they ask for little else, which says more about looking than about type.';

/** A page as Pagefind hands it over once `term` is searched for. */
function found(content: string, term: string, extra: Partial<FoundPage> = {}): FoundPage {
	return {
		url: '/2026/12/06/stealing-fonts-from-ai-labs/',
		meta: { title: 'Stealing fonts from AI labs', type: 'article', date: '2026-12-06', author: 'Casey Gollan' },
		content,
		excerpt: content.split(' ').slice(0, 30).join(' '),
		weighted_locations: term ? content.split(' ').flatMap((word, location) => (word.toLowerCase().includes(term) ? [{ location, balanced_score: 1 }] : [])) : [],
		...extra
	};
}

const intro = `Each typeface, and also a deep product usage breakdown. For example: Anthropic does not actually appear to use their custom "Anthropic Mono" font for code in Claude. ${filler}`;
const licences = `Licences. ${filler} The licence Anthropic bought covers the web and nothing else.`;
const sections = `${intro} ${licences}`;

const meta = { title: 'Site/SearchResult', component: SearchResult, args: { page: found(sections, 'anthropic', { anchors: [{ element: 'h2', id: 'search-heading-1', text: 'Licences', location: intro.split(' ').length }] }) } } satisfies Meta<typeof SearchResult>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Two passages, one under a heading of the page. */
export const Default: Story = {};
export const OnePassage: Story = { args: { page: found(intro, 'anthropic') } };
/** The best five, and a button for the rest. */
export const ManyPassages: Story = { args: { page: found(Array.from({ length: 12 }, () => intro).join(' '), 'anthropic') } };
/** Its passages were all showing when search was last open. */
export const Unfolded: Story = { args: { ...ManyPassages.args, unfolded: true } };
export const WithPicture: Story = { args: { page: found(sections, 'anthropic', { meta: { title: 'Stealing fonts from AI labs', type: 'article', date: '2026-12-06', image: '/author-avatar.webp', image_alt: 'Casey' } }) } };
/** Are.na's pages are on another site. */
export const Elsewhere: Story = { args: { page: found('A block about Anthropic.', 'anthropic', { url: 'https://www.are.na/block/1', meta: { title: 'A block', type: 'arena', date: '2026-01-02', author: 'Casey Gollan' } }) } };
/** Only filters ticked, no words searched for. */
export const NoWords: Story = { args: { page: found(intro, '') } };
export const Phone: Story = { globals: { viewport: { value: 'mobile1' } } };
