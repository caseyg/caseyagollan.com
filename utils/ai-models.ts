import { MODELS_SOURCE, providerModels } from '../src/lib/ai-models';

/**
 * Refreshes src/lib/data/ai-models.json from models.dev: the models a model field suggests until
 * today's arrive from /api/ai-models, and where they can't. Run with `bun run models`.
 */
const response = await fetch(MODELS_SOURCE);
if (!response.ok) throw new Error(`models.dev answered ${response.status}`);
const providers = providerModels(await response.json());
await Bun.write(new URL('../src/lib/data/ai-models.json', import.meta.url), JSON.stringify({ source: 'https://models.dev', updated: new Date().toISOString().slice(0, 10), providers }, null, '\t') + '\n');
console.log(providers.map(provider => `${provider.name}: ${provider.models.length}`).join(', '));
