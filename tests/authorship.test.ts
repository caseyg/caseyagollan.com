import { describe, expect, test } from 'bun:test';
import { fromHtml } from 'hast-util-from-html';
import { AI_MODELS, aiLevel, aiDisclosure, aiDisclosureValue, aiLabel, aiModel, aiWarning, attributionParts, attributionStatement, attribution, attributionWithMarks, authorship, postAttribution, statedAttribution } from '../src/lib/authorship';
import { providerModels } from '../src/lib/ai-models';
import { AI_PROVIDERS, aiAuthor, aiProvider } from '../src/lib/ai-providers';
import { asksAuthor } from '../src/lib/paste-author';
import { renderContent } from '../src/lib/utils/renderContent';
import { htmlToMarkdown } from '../src/lib/utils/htmlToMarkdown';
import { readableText } from '../src/lib/server/publishing/readable-text';
import { publicationForPost } from '../src/lib/server/publishing/publication';
import { syndicate, syndicationText } from '../src/lib/server/publishing/syndication';
import { parsePost } from '../src/lib/server/parse-post';
import { entryFromFields } from '../src/lib/server/publishing/composer';

describe('the <ai> mark', () => {
	test('wraps words in a line, with the Markdown inside still read', () => {
		expect(renderContent('Mine. <ai>Its **own** words.</ai>').trim()).toBe('<p>Mine. <ai ai-disclosure="ai-assisted">Its <strong>own</strong> words.</ai></p>');
		expect(renderContent('<ai by="Claude">All of it.</ai>').trim()).toBe('<p><ai by="Claude" ai-disclosure="ai-assisted" ai-model="Claude" ai-provider="Anthropic">All of it.</ai></p>');
	});

	test('wraps whole paragraphs and lists', () => {
		const html = renderContent('<ai>\n\nOne paragraph.\n\n- and\n- a list\n\n</ai>\n\nMine.');
		expect(html.replace(/\n/g, '')).toBe('<ai ai-disclosure="ai-assisted"><p>One paragraph.</p><ul><li>and</li><li>a list</li></ul></ai><p>Mine.</p>');
	});

	test('keeps nothing but which AI', () => {
		expect(renderContent('<ai by="Claude" onclick="x()" style="color:red">words</ai>').trim()).toBe('<p><ai by="Claude" ai-disclosure="ai-assisted" ai-model="Claude" ai-provider="Anthropic">words</ai></p>');
		expect(renderContent('<ai>words</ai>', 'html')).toBe('<ai ai-disclosure="ai-assisted">words</ai>');
	});

	test('survives HTML turned into Markdown', () => {
		expect(htmlToMarkdown('<p>Mine. <ai by="Claude">Its <em>own</em> words.</ai></p>')).toBe('Mine. <ai by="Claude">Its *own* words.</ai>');
	});

	test('goes out to social copies as its words, paragraphs kept apart', () => {
		const text = (markdown: string) => readableText(fromHtml(renderContent(markdown), { fragment: true }));
		expect(text('Mine. <ai>Its words.</ai>')).toBe('Mine. Its words.');
		expect(text('<ai>\n\nOne.\n\nTwo.\n\n</ai>\n\nMine.')).toBe('One.\n\nTwo.\n\nMine.');
	});
});

describe('AI Attribution statement', () => {
	const of = (markdown: string) => attribution(authorship(renderContent(markdown)));

	test('none for a post with no marked words', () => {
		expect(of('All of this is mine.')).toBeUndefined();
	});

	test('says how much of the post an AI wrote', () => {
		expect(of('one two three four five six seven eight <ai>nine ten</ai>')?.short).toBe('AIA Ph Nc Hin R v1.0');
		expect(of('one two three four five <ai>six seven eight nine ten</ai>')?.short).toBe('AIA HAb Nc Hin R v1.0');
		expect(of('one two <ai>three four five six seven eight nine ten</ai>')?.short).toBe('AIA PAI Nc Hin R v1.0');
		expect(of('<ai>\n\none two\n\nthree\n\n</ai>')?.short).toBe('AIA EAI Nc Hin R v1.0');
	});

	test('names the AI when the mark does, and reads out in words', () => {
		const found = of('one two three four <ai by="Claude">five</ai>');
		expect(found).toEqual({ short: 'AIA Ph Nc Hin R Claude v1.0', full: 'AIA Primarily human, New content, Human-initiated, Reviewed, Claude v1.0' });
	});

	test('counts no code, and words not marks', () => {
		expect(authorship(renderContent('Mine `code here` <ai>its **two**</ai>'))).toEqual({ words: 3, aiWords: 2, by: [] });
	});

	test('a statement written on the post wins over the marks', () => {
		expect(statedAttribution('AIA Ph Se Hin R Claude v1.0')?.full).toBe('AIA Primarily human, Stylistic edits, Human-initiated, Reviewed, Claude v1.0');
		expect(statedAttribution(['AIA Eh v1.0'])).toEqual({ short: 'AIA Eh v1.0', full: 'AIA Entirely human, v1.0' });
		expect(statedAttribution('nothing like one')).toBeUndefined();
		expect(postAttribution('<p><ai>all</ai></p>', ['AIA Ph Se Hin R v1.0'])?.short).toBe('AIA Ph Se Hin R v1.0');
		expect(postAttribution('<p><ai>all</ai></p>')?.short).toBe('AIA EAI Nc Hin R v1.0');
	});
});

describe('models with a look of their own', () => {
	test('a mark belongs to a model when its by says so, however it is written', () => {
		expect(aiModel('Claude')?.id).toBe('claude');
		expect(aiModel('claude-sonnet-5-5')?.id).toBe('claude');
		expect(aiModel('GPT-5')?.id).toBe('chatgpt');
		expect(aiModel('OpenAI o3')?.id).toBe('chatgpt');
		expect(aiModel('Gemini 3 Pro')?.id).toBe('gemini');
		expect(aiModel('GLM 5.3')?.id).toBe('glm');
		expect(aiModel('Z.ai')?.id).toBe('glm');
		expect(aiModel('deepseek-chat')?.id).toBe('deepseek');
		expect(aiModel('Mistral')).toBeUndefined();
		expect(aiModel('')).toBeUndefined();
	});

	test('a social copy of a post with an AI\'s words goes out under a warning', async () => {
		expect(aiWarning('<p>All mine.</p>')).toBeUndefined();
		// In the AI label's words: how much of it, from the marks or the statement written on the post.
		expect(aiWarning('<p>Mine. <ai by="Claude Fable 5.2">Not mine.</ai> <ai by="gpt-5">Nor this.</ai></p>')).toBe('Mostly AI');
		expect(aiWarning('<p>Mine, all of these words. <ai>Not mine.</ai></p>')).toBe('Some AI');
		expect(aiWarning('<ai><p>None of it mine.</p></ai>')).toBe('AI Slop');
		expect(aiWarning('<p>All mine.</p>', 'AIA Ph Nc Hin R Claude v1.0')).toBe('Some AI');
		expect(aiWarning('<p>All mine.</p>', 'AIA Eh v1.0')).toBeUndefined();

		const post = parsePost('---\ndate: 2026-12-06\n---\nMine. <ai by="Claude Fable 5.2">Not mine.</ai>', 'notes', '2026-12-06-mixed.md');
		const publication = await publicationForPost(post);
		expect(publication.warning).toBe('Mostly AI');
		expect((await publicationForPost(parsePost('---\ndate: 2026-12-06\n---\nAll mine.', 'notes', '2026-12-06-mine.md'))).warning).toBeUndefined();

		// Mastodon carries it as the content warning; the text is as it was.
		const copy = { ...publication, idempotencyKey: 'k' };
		let sent: URLSearchParams | undefined;
		await syndicate('mastodon', copy, { mastodon: { instance: 'https://mastodon.social', token: 'secret' } }, async (_url, init) => {
			sent = new URLSearchParams(String(init?.body));
			return Response.json({ url: 'https://mastodon.social/@casey/1', id: '1' });
		});
		expect(sent?.get('spoiler_text')).toBe('Mostly AI');
		expect(sent?.get('status')).not.toContain('Mostly AI');

		// Bluesky has no label for it, so a copy nobody rewrote opens with it, inside the limit.
		const blue = syndicationText(copy, 300, 3000, 'bluesky');
		expect(blue.startsWith('Mostly AI\n\nMine. Not mine.')).toBe(true);
		expect(syndicationText({ ...copy, text: 'word '.repeat(200) }, 300, 3000, 'bluesky').length).toBeLessThanOrEqual(300);
		expect(syndicationText({ ...copy, draft: 'Rewritten.' }, 300, 3000, 'bluesky')).toBe('Rewritten.');
	});

	test('a statement comes apart into the toolkit\'s parts and goes back together', () => {
		const parts = attributionParts('AIA Ph SeCe Hin R Claude Fable 5.2 v1.0')!;
		expect(parts).toEqual({ proportion: 'Ph', contributions: ['Se', 'Ce'], initiatives: ['Hin'], review: 'R', model: 'Claude Fable 5.2' });
		// As the toolkit writes it: the parts of one question run together.
		expect(attributionStatement(parts)).toBe('AIA Ph SeCe Hin R Claude Fable 5.2 v1.0');
		expect(attributionParts('AIA Ph Se Ce Hin R Claude v1.0')).toEqual({ proportion: 'Ph', contributions: ['Se', 'Ce'], initiatives: ['Hin'], review: 'R', model: 'Claude' });
		expect(attributionStatement({ proportion: 'PAI', contributions: ['Nc', 'Se'], initiatives: ['Ain', 'Hin'], review: 'Nr' })).toBe('AIA PAI SeNc HinAin Nr v1.0');
		expect(attributionStatement({ proportion: 'Eh', contributions: [], initiatives: [] })).toBe('AIA Eh v1.0');
		expect(attributionStatement({ contributions: [], initiatives: [] })).toBe('');
		expect(attributionParts('not one')).toBeUndefined();
		expect(statedAttribution('AIA Ph SeCe Hin R Claude Fable 5.2 v1.0')?.full).toBe('AIA Primarily human, Stylistic edits, Content edits, Human-initiated, Reviewed, Claude Fable 5.2 v1.0');
	});

	test('the composer sends a written statement as ai-attribution, and a post keeps it', () => {
		const entry = entryFromFields('note', { content: 'Hello', 'ai-attribution': 'AIA  Ph Ce Hin R Claude v1.0' }, 'America/New_York');
		expect(entry.properties['ai-attribution']).toEqual(['AIA Ph Ce Hin R Claude v1.0']);
		expect(entryFromFields('note', { content: 'Hello', 'ai-attribution': 'nonsense' }, 'America/New_York').properties['ai-attribution']).toBeUndefined();
		const post = parsePost('---\ndate: 2026-12-06\nai-attribution: AIA Ph Ce Hin R Claude v1.0\n---\nHello', 'notes', '2026-12-06-stated.md');
		expect(postAttribution('<p>Hello</p>', post.properties?.['ai-attribution'])?.short).toBe('AIA Ph Ce Hin R Claude v1.0');
	});

	test('each model has its mark, drawn in its brand colour', async () => {
		const css = await Bun.file(new URL('../src/app.css', import.meta.url)).text();
		for (const one of AI_MODELS) {
			expect(await Bun.file(new URL(`../static/logos/ai/${one.id}.svg`, import.meta.url)).exists()).toBe(true);
			expect(css).toContain(`--logo-ai: url('/logos/ai/${one.id}.svg'); --logo-ai-color: var(--brand-ai-${one.id});`);
		}
	});

	test('the tip names the maker and the model as the mark has it', () => {
		expect(aiLabel('Claude')).toBe('Anthropic · Claude');
		expect(aiLabel('Claude Fable 5.2')).toBe('Anthropic · Claude Fable 5.2');
		expect(aiLabel('gpt-5')).toBe('OpenAI · gpt-5');
		expect(aiLabel('OpenAI')).toBe('OpenAI · ChatGPT');
		expect(aiLabel('OpenAI o3')).toBe('OpenAI o3');
		expect(aiLabel('DeepSeek')).toBe('DeepSeek');
		expect(aiLabel('GLM 5.3')).toBe('Z.ai · GLM 5.3');
		expect(aiLabel('Mistral Large')).toBe('Mistral Large');
		expect(aiLabel('')).toBe('AI');
		expect(aiLabel(null)).toBe('AI');
	});

	test('the stylesheet has a rule and tokens for each, matching the same words', async () => {
		const css = await Bun.file(new URL('../src/app.css', import.meta.url)).text();
		for (const model of AI_MODELS) {
			expect(css).toContain(`ai:is(${model.match.map(word => `[by*='${word}' i]`).join(', ')})`);
			expect(css).toContain(`${model.font}:`);
			expect(css).toContain(`${model.color}:`);
			expect(css).toContain(`'${model.face}'`);
			expect(css).toContain(`--brand-ai-${model.id}: ${model.brand};`);
			if (model.own) {
				expect(css).toContain(`${model.font}: '${model.own}', '${model.face}'`);
				expect(css).toMatch(new RegExp(`@font-face[^}]*font-family: '${model.own}';\\s*src: url\\('https://files\\.caseyagollan\\.com/fonts/`));
			}
		}
	});
});

test('a statement falls on one of four plain steps', async () => {
	const { aiLevel } = await import('../src/lib/authorship');
	expect(['Eh', 'Ph', 'HAb', 'PAI', 'EAI'].map((code) => aiLevel(code))).toEqual(['none', 'some', 'some', 'mostly', 'slop']);
	expect(aiLevel('AIA Ph SeCe Hin R Claude v1.0')).toBe('some');
	expect(aiLevel('AIA Nc Hin v1.0')).toBeUndefined();
	expect(aiLevel('Se')).toBeUndefined();
});

test('every step of AI use has a sign in the safety colours', async () => {
	const { AI_SIGNS, SIGN_COLORS, signInk } = await import('../src/lib/ai-signs');
	const { AI_LEVELS } = await import('../src/lib/authorship');
	for (const level of Object.keys(AI_LEVELS)) {
		const sign = AI_SIGNS[level as keyof typeof AI_SIGNS];
		for (const part of [sign.frame, sign.plate, sign.letters, sign.body]) expect(SIGN_COLORS[part]).toBeDefined();
		expect(sign.letters).not.toBe(sign.plate);
	}
	expect(signInk('yellow')).toBe('black');
	expect(signInk('green')).toBe('white');
});

describe('W3C AI content disclosure', () => {
	test('a post discloses by AI involvement and review, not by how much', () => {
		expect(aiDisclosure('<p>Mine.</p>')).toBeUndefined();
		expect(aiDisclosure('<p>Mine. <ai by="Claude Fable 5.2">Not mine.</ai></p>')).toEqual({ value: 'ai-assisted', model: 'Claude Fable 5.2', provider: 'Anthropic' });
		expect(aiDisclosure('<p>Mine.</p>', 'AIA Eh v1.0')).toEqual({ value: 'human-only' });
		expect(aiDisclosure('<p>Mine.</p>', 'AIA Ph Se Hin R gpt-5 v1.0')).toEqual({ value: 'ai-assisted', model: 'gpt-5', provider: 'OpenAI' });
		expect(aiDisclosure('<p><ai>All of it.</ai></p>', 'AIA EAI Nc Ain Nr v1.0')).toEqual({ value: 'ai-autonomous' });
		// Both AI values assert review one way or the other, so a statement that leaves it unsaid discloses nothing.
		expect(aiDisclosure('<p>Mine.</p>', 'AIA Ph Se v1.0')).toBeUndefined();
		// Two models: neither is the page's one model.
		expect(aiDisclosure('<p><ai by="Claude">One.</ai> <ai by="gpt-5">Two.</ai></p>')).toEqual({ value: 'ai-assisted' });
	});

	test('values are read whole, whatever their case', () => {
		expect(aiDisclosureValue('AI-Assisted')).toBe('ai-assisted');
		expect(aiDisclosureValue(' ai-assisted')).toBeUndefined();
		expect(aiDisclosureValue('mixed')).toBeUndefined();
	});

	test('rendered runs carry the attributes', () => {
		expect(renderContent('Mine. <ai by="Claude Fable 5.2">Not mine.</ai>')).toContain('<ai by="Claude Fable 5.2" ai-disclosure="ai-assisted" ai-model="Claude Fable 5.2" ai-provider="Anthropic">');
		expect(renderContent('<ai>Not mine.</ai>')).toContain('<ai ai-disclosure="ai-assisted">');
		expect(renderContent('<ai by="Llama">Not mine.</ai>', 'markdown', 'ai-autonomous')).toContain('<ai by="Llama" ai-disclosure="ai-autonomous" ai-model="Llama">');
		// A run can say for itself that nobody read it; nothing else written on a mark is kept.
		expect(renderContent('<ai ai-disclosure="ai-autonomous" ai-model="x" onclick="y">Unread.</ai>')).toContain('<ai ai-disclosure="ai-autonomous">');
		expect(renderContent('<ai ai-disclosure="human-only">No.</ai>')).toContain('<ai ai-disclosure="ai-assisted">');
		expect(renderContent('No marks.')).not.toContain('ai-disclosure');
	});
});

describe('AI label on cards and in feeds', () => {
	test('a post with no marks and no statement has no label, and is not rendered to find out', async () => {
		const { postAiStatement } = await import('../src/lib/post-ai');
		expect(postAiStatement({ content: 'All mine. The word <aim> is not a mark.', contentFormat: 'markdown' })).toBeUndefined();
	});

	test('marks give a card its label, and a statement written on the post wins', async () => {
		const { postAiStatement } = await import('../src/lib/post-ai');
		const content = 'Mine, mostly, and at some length. <ai by="Claude Fable 5.2">One of its own.</ai> Then mine again for a while.';
		expect(aiLevel(postAiStatement({ content, contentFormat: 'markdown' }))).toBe('some');
		expect(aiLevel(postAiStatement({ content, contentFormat: 'markdown', properties: { 'ai-attribution': ['AIA PAI Nc Hin R Claude v1.0'] } }))).toBe('mostly');
		expect(aiLevel(postAiStatement({ content: 'No marks here.', contentFormat: 'markdown', properties: { 'ai-attribution': ['AIA Eh v1.0'] } }))).toBe('none');
	});

	test('a list that carries only the start of a post sends the label worked out from all of it', async () => {
		const { postAiStatement } = await import('../src/lib/post-ai');
		const content = `${'Mine. '.repeat(200)}<ai by="Claude">Its own, far past the cut.</ai>`;
		const aiStatement = postAiStatement({ content, contentFormat: 'markdown' });
		expect(aiLevel(aiStatement)).toBe('some');
		expect(postAiStatement({ content: content.slice(0, 600), contentFormat: 'markdown', aiStatement })).toBe(aiStatement);
	});

	test('the label in words names the step and the models, never the statement', async () => {
		const { aiLabelText } = await import('../src/lib/authorship');
		expect(aiLabelText('AIA Ph Nc Hin R Claude Fable 5.2 v1.0')).toBe('Some AI: Anthropic · Claude Fable 5.2');
		expect(aiLabelText('AIA EAI v1.0')).toBe('AI Slop');
		expect(aiLabelText('AIA Hin R v1.0')).toBe('');
		expect(aiLabelText(undefined)).toBe('');
	});
});

describe('a passage marked after its attribution was written by hand', () => {
	const with_ = (stated: string, content: string) => attributionWithMarks(stated, renderContent(content));
	const half = 'one two three four five <ai by="Claude Fable 5.2">six seven eight nine ten</ai>';

	test('the share and models follow the marks, and the rest stays as written', () => {
		expect(with_('AIA Ph Se Hin Nr gpt-5 v1.0', half)).toBe('AIA HAb SeNc Hin Nr gpt-5, Claude Fable 5.2 v1.0');
		expect(with_('AIA Eh v1.0', half)).toBe('AIA HAb Nc Hin R Claude Fable 5.2 v1.0');
	});

	test('the share never goes down, and a model is named once', () => {
		expect(with_('AIA PAI Nc Hin R Claude Fable 5.2 v1.0', half)).toBe('AIA PAI Nc Hin R Claude Fable 5.2 v1.0');
	});

	test('nothing is written where nothing was, or where nothing is marked', () => {
		expect(with_('', half)).toBe('');
		expect(with_('AIA Eh v1.0', 'All mine.')).toBe('AIA Eh v1.0');
	});
});

test('a provider and a model make one name for the mark', () => {
	expect(aiAuthor('Anthropic', ' Claude Fable 5.2 ')).toBe('Claude Fable 5.2');
	expect(aiAuthor('Anthropic', '')).toBe('Claude');
	expect(aiAuthor('Inference Cooperative', '')).toBe('Inference Cooperative');
	expect(aiAuthor('', '')).toBe('');
	expect(aiProvider('claude fable 5.2')).toBe('Anthropic');
	expect(aiProvider('gpt-9')).toBe('OpenAI');
	expect(aiProvider('Llama')).toBeUndefined();
	for (const model of AI_MODELS) expect(AI_PROVIDERS).toContain(model.maker);
});

test('a paste is asked about when it could be somebody else\'s words', () => {
	const paste = (data: Record<string, string>) => asksAuthor({ getData: (type: string) => data[type] ?? '' } as DataTransfer);
	expect(paste({ 'text/plain': 'A passage from somewhere else.' })).toBe(true);
	expect(paste({ 'text/plain': 'two words' })).toBe(false);
	expect(paste({ 'text/plain': 'https://example.com/a-page' })).toBe(false);
	expect(paste({})).toBe(false);
	// Copied out of the editor or a post: its marks come along.
	expect(paste({ 'text/plain': 'A passage from this editor.', 'application/x-lexical-editor': '{}' })).toBe(false);
	expect(paste({ 'text/plain': 'A passage already marked here.', 'text/html': '<p><ai by="Claude">A passage already marked here.</ai></p>' })).toBe(false);
});

test('the model list is each provider\'s, newest first, and a catalogue without one is refused', () => {
	const of = (...models: [string, string][]) => ({ models: Object.fromEntries(models.map(([name, release_date], index) => [String(index), { name, release_date }])) });
	const all = { anthropic: of(['Old', '2025-01-01'], ['New ', '2026-12-21'], ['New', '2026-12-20']), openai: of(['A', '2026']), google: of(['B', '2026']), 'inference-coop': of(['C', '2026']) };
	expect(providerModels(all)[0]).toEqual({ name: 'Anthropic', models: ['New', 'Old'] });
	expect(() => providerModels({ ...all, openai: of() })).toThrow();
	expect(() => providerModels(null)).toThrow();
});
