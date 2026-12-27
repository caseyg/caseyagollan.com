/** The providers whose models a model field suggests, by their id at models.dev. */
const PROVIDERS: [id: string, name: string][] = [['anthropic', 'Anthropic'], ['openai', 'OpenAI'], ['google', 'Google'], ['inference-coop', 'Inference Cooperative']];

export const MODELS_SOURCE = 'https://models.dev/api.json';

export interface ProviderModels { name: string; models: string[] }

/** Each provider's models out of the models.dev catalogue, newest first. Throws on one that lacks a provider or its models. */
export function providerModels(catalogue: unknown): ProviderModels[] {
	const all = catalogue as Record<string, { models?: Record<string, { name: string; release_date?: string }> } | undefined>;
	return PROVIDERS.map(([id, name]) => {
		const newest = Object.values(all?.[id]?.models ?? {}).sort((a, b) => (b.release_date ?? '').localeCompare(a.release_date ?? ''));
		const models = [...new Set(newest.map(model => model.name.trim()).filter(Boolean))];
		if (!models.length) throw new Error(`models.dev has no models for ${id}`);
		return { name, models };
	});
}
