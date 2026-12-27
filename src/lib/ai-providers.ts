import listed from '$lib/data/ai-models.json';
import type { ProviderModels } from '$lib/ai-models';
import { AI_MODELS, aiModel } from '$lib/authorship';

/** The providers an AI's words can be put down to: those the model list has, then makers with a look of their own it lacks. */
export const AI_PROVIDERS: string[] = [...new Set([...listed.providers.map(one => one.name), ...AI_MODELS.map(one => one.maker)])];

/** Whose a model is: the provider that lists it, else the maker its name gives away. */
export function aiProvider(model: string, providers: ProviderModels[] = listed.providers): string | undefined {
	const said = model.trim().toLowerCase();
	if (!said) return undefined;
	return providers.find(one => one.models.some(name => name.toLowerCase() === said))?.name ?? aiModel(said)?.maker;
}

/** What a mark says for a provider and a model: the model, else the provider's own name for its AI ("Claude"), else nothing. */
export function aiAuthor(provider: string, model: string): string {
	return model.trim() || (AI_MODELS.find(one => one.maker === provider)?.name ?? provider);
}
