import type { Meta, StoryObj } from '@storybook/sveltekit';
import { subjectShort, type SlopItem } from '$lib/slop';
import SlopIndex from './SlopIndex.svelte';

const post = (date: string, title: string, level: SlopItem['level'], ...models: string[]): SlopItem =>
	({ key: title, href: '#', kind: 'article', title, date, level, models, uses: [], about: [] });
const about = (item: SlopItem, ...subjects: string[]): SlopItem => ({ ...item, about: subjects, note: (subjects.length > 1 ? subjects.filter((subject) => subject !== 'AI') : subjects).map(subjectShort).join(', ') });

const meta = {
	title: 'Posts/SlopIndex',
	component: SlopIndex,
	args: {
		items: [
			post('2026-12-26', '2026-12-26 Changelog', 'slop', 'Claude Opus 5.5'),
			post('2026-12-17', 'How I am writing/why I am posting', 'none'),
			about(post('2026-12-06', 'Stealing fonts from AI labs', 'some', 'Claude Opus 5.5', 'GPT-5.5'), 'AI'),
			post('2026-11-14', 'Notes from a meeting, cleaned up by two models with a title that runs on', 'mostly', 'Gemini 3 Pro'),
			post('2025-11-30', '2025-11-29 Changelog', 'slop'),
			post('2025-10-12', 'Stupid question', 'some', 'Claude'),
			about(post('2024-09-01', 'Why A.I. isn’t going to make art', undefined), 'AI', 'Large language models', 'AI labs', 'Agents', 'Frontier models'),
			post('2022-11-23', 'A reply from before', 'pre'),
			{ ...post('2012-07-08', 'Idea for a blog post:', 'slop'), uses: ['Markov'], note: 'Markov' },
			post('2012-07-02', 'Looming, lurking', 'pre'),
			about(post('2010-02-20', 'Sentences on Conceptual Art', 'pre'), 'Algorithmic art')
		]
	}
} satisfies Meta<typeof SlopIndex>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
