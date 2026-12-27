import { aiProvider } from './ai-providers';
import type { IndexItem } from './post-index';
import { AI_CUTOFF, type SlopChoice } from './slop';

/** A day the AI slop and friends list is parted at. */
export interface AiDate {
	/** `2023-03-14`; one entry per day. */
	date: string;
	/** What happened, as a sentence without its stop: "Claude Opus 5.5 is released". */
	text: string;
	/** Where the day is from: the maker's announcement where there is one. */
	href: string;
	/** The models or makers it is about, as a post would name them. */
	by: string[];
}

/** Newest first. The models posts here are made with, and the days that led to them; `AI_CUTOFF` has a note of its own. */
export const AI_DATES: readonly AiDate[] = [
	{ date: '2026-11-09', text: 'Claude Fable 5.2 is released', href: 'https://www.macrumors.com/2026/11/09/anthropic-launches-claude-fable-5-2/', by: ['Claude Fable 5.2'] },
	{ date: '2026-09-22', text: 'Claude Opus 5.5 is released', href: 'https://www.anthropic.com/news/claude-opus-5-5', by: ['Claude Opus 5.5'] },
	{ date: '2025-05-16', text: 'OpenAI Codex is released', href: 'https://openai.com/index/introducing-codex/', by: ['OpenAI Codex'] },
	{ date: '2025-02-24', text: 'Claude Code is released', href: 'https://www.anthropic.com/news/claude-3-7-sonnet', by: ['Claude'] },
	{ date: '2025-01-20', text: 'DeepSeek-R1 is released with open weights', href: 'https://api-docs.deepseek.com/news/news250120', by: ['DeepSeek'] },
	{ date: '2024-09-12', text: 'OpenAI previews o1, which reasons before it answers', href: 'https://en.wikipedia.org/wiki/OpenAI_o1', by: ['OpenAI'] },
	{ date: '2024-05-13', text: 'GPT-4o is released', href: 'https://en.wikipedia.org/wiki/GPT-4o', by: ['OpenAI'] },
	{ date: '2023-12-06', text: 'Gemini is announced', href: 'https://en.wikipedia.org/wiki/Gemini_(language_model)', by: ['Gemini'] },
	{ date: '2023-03-14', text: 'GPT-4 and the first Claude are released', href: 'https://www.anthropic.com/news/introducing-claude', by: ['OpenAI', 'Claude'] },
	{ date: '2023-02-24', text: 'Meta announces Llama', href: 'https://en.wikipedia.org/wiki/Llama_(language_model)', by: ['Llama'] },
	{ date: '2022-08-22', text: 'Stable Diffusion is released', href: 'https://en.wikipedia.org/wiki/Stable_Diffusion', by: ['Stable Diffusion'] },
	{ date: '2022-04-06', text: 'DALL·E 2 is announced', href: 'https://en.wikipedia.org/wiki/DALL-E', by: ['OpenAI'] },
	{ date: '2021-06-29', text: 'GitHub Copilot is previewed', href: 'https://github.blog/news-insights/product-news/introducing-github-copilot-ai-pair-programmer/', by: ['GitHub Copilot'] },
	{ date: '2020-06-11', text: 'GPT-3 opens to developers', href: 'https://en.wikipedia.org/wiki/GPT-3', by: ['OpenAI'] },
	{ date: '2019-02-14', text: 'OpenAI announces GPT-2 and holds the full model back', href: 'https://openai.com/index/better-language-models/', by: ['OpenAI'] },
	{ date: '2017-06-12', text: '“Attention Is All You Need” introduces the transformer', href: 'https://arxiv.org/abs/1706.03762', by: ['Google'] },
	{ date: '2016-11-15', text: 'Google Translate moves to a neural network', href: 'https://en.wikipedia.org/wiki/Google_Neural_Machine_Translation', by: ['Google Translate'] },
	{ date: '2016-03-15', text: 'AlphaGo beats Lee Sedol, four games to one', href: 'https://en.wikipedia.org/wiki/AlphaGo_versus_Lee_Sedol', by: ['Google'] },
	{ date: '2015-06-17', text: 'Google shows the pictures that become DeepDream', href: 'https://en.wikipedia.org/wiki/DeepDream', by: ['Google'] },
	{ date: '2012-09-30', text: 'AlexNet wins the ImageNet challenge', href: 'https://en.wikipedia.org/wiki/AlexNet', by: ['AlexNet'] },
	{ date: '2011-10-04', text: 'Apple announces Siri on the iPhone', href: 'https://en.wikipedia.org/wiki/Siri', by: ['Siri'] },
	{ date: '2011-02-16', text: 'IBM’s Watson wins Jeopardy!', href: 'https://en.wikipedia.org/wiki/IBM_Watson', by: ['Watson'] }
];

const fold = (name: string) => name.toLowerCase();

/** Whether a day is about a provider and a model chosen. */
function isChosen({ by }: AiDate, { providers, models }: SlopChoice): boolean {
	const has = (names: readonly string[], name: string) => !names.length || names.some((one) => fold(one) === fold(name));
	return by.some((name) => has(providers, aiProvider(name) ?? '') && has(models, name));
}

/**
 * The days to part a list at, newest first, with `AI_CUTOFF` always among them. With a provider or a
 * model chosen, only its own. In a list that is narrowed any other way, days with no post between
 * them give way to the newest, so a few posts aren't lost among them. None newer than the first post.
 */
export function datesBetween(items: readonly IndexItem[], choice: SlopChoice, narrowed: boolean): string[] {
	const named = !!(choice.providers.length || choice.models.length);
	const days = items.map((item) => item.date).filter(Boolean);
	const dates = AI_DATES.filter((one) => one.date <= (days[0] ?? '') && (!named || isChosen(one, choice))).map(({ date }) => date);
	const all = [...dates, AI_CUTOFF].sort().reverse();
	if (!narrowed || named) return all;
	/** How many posts are on or after a day: the same for two days with none between them. */
	const above = (date: string) => days.filter((day) => day >= date).length;
	return all.filter((date, i) => date === AI_CUTOFF || ((!i || above(all[i - 1]) !== above(date)) && above(date) !== above(AI_CUTOFF)));
}
