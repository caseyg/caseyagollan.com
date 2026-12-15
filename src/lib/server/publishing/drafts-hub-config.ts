/** How the site reaches the Otso drafts hub; kept small, since the Worker's own entry (`worker.mjs`) uses it for live sockets. */
import { authStore } from '../indieauth/contracts';
import { draftsConfig, type PublishingEnvironment } from './config';
import type { DraftsHubConfig } from './drafts-hub';

/** The site's token for the drafts hub, for a few minutes per isolate: the auth store renews it before it runs out. */
let hubToken: { token: string; until: number } | undefined;

/** How the site reaches the Otso drafts hub, signed in with a token it issues itself; undefined where there is no hub. */
export function hubConfig(env: PublishingEnvironment | undefined): DraftsHubConfig | undefined {
	const url = env?.DRAFTS_HUB_URL?.trim();
	const auth = env ? authStore(env) : undefined;
	if (!url || !auth || !draftsConfig(env)) return undefined;
	return {
		url,
		fetch: env?.DRAFTS_HUB ? request => env.DRAFTS_HUB!.fetch(request) : undefined,
		token: async () => {
			if (hubToken && hubToken.until > Date.now()) return hubToken.token;
			const { token } = await auth.invoke('siteToken', { name: 'Drafts hub', scope: ['create'] });
			hubToken = { token, until: Date.now() + 5 * 60_000 };
			return token;
		}
	};
}

