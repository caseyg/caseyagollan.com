/**
 * Refreshes src/lib/data/ai-models.json, the models a model field suggests, from models.dev:
 * the names Anthropic, OpenAI, Google and the Inference Cooperative list, newest first.
 * Run with `bun run models`.
 */
const PROVIDERS: [id: string, name: string][] = [['anthropic', 'Anthropic'], ['openai', 'OpenAI'], ['google', 'Google'], ['inference-coop', 'Inference Cooperative']];

interface Listed { name: string; release_date?: string }
const response = await fetch('https://models.dev/api.json');
if (!response.ok) throw new Error(`models.dev answered ${response.status}`);
const all = await response.json() as Record<string, { models: Record<string, Listed> }>;
const providers = PROVIDERS.map(([id, name]) => {
	if (!all[id]) throw new Error(`models.dev has no provider ${id}`);
	const newest = Object.values(all[id].models).sort((a, b) => (b.release_date ?? '').localeCompare(a.release_date ?? ''));
	return { name, models: [...new Set(newest.map(model => model.name.trim()).filter(Boolean))] };
});
await Bun.write(new URL('../src/lib/data/ai-models.json', import.meta.url), JSON.stringify({ source: 'https://models.dev', updated: new Date().toISOString().slice(0, 10), providers }, null, '\t') + '\n');
console.log(providers.map(provider => `${provider.name}: ${provider.models.length}`).join(', '));
