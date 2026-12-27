import listed from '$lib/data/ai-models.json';
import type { ProviderModels } from '$lib/ai-models';

let providers = $state.raw<ProviderModels[]>(listed.providers);
let asked = false;

/** Each provider's models: the build's copy until `refresh` brings today's from models.dev. */
export const liveModels = {
	get providers() { return providers; },
	/** Asks once a visit. Where it can't be reached the build's copy stays. */
	async refresh() {
		if (asked) return;
		asked = true;
		try {
			const answer = await fetch('/api/ai-models');
			if (!answer.ok) throw new Error(String(answer.status));
			const found = await answer.json() as { providers?: ProviderModels[] };
			if (found.providers?.length) providers = found.providers;
		} catch { asked = false; }
	}
};
