import type { RequestHandler } from './$types';
import { ProtocolError } from '$lib/server/publishing/auth';
import { draftsConfig } from '$lib/server/publishing/config';
import { draftStore } from '$lib/server/publishing/composer-route';
import { editorSession } from '$lib/server/publishing/syndication-editor';
import { fileDraftHistory, hubDraftHistory } from '$lib/server/post-history';

const PRIVATE = { 'cache-control': 'no-store', vary: 'Cookie' };

/**
 * A composer draft's versions, oldest first, for the owner: `GET ?id=`. A draft on the drafts
 * hub gives one version per sitting of writing, from its document; a draft that is a file in
 * the drafts repository gives one per commit.
 */
export const GET: RequestHandler = async ({ request, url, platform, fetch }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to see a draft’s history.' }, { status: 401, headers: PRIVATE });
	const store = draftStore(env);
	const id = url.searchParams.get('id') ?? '';
	if (!store || !id) return Response.json({ error: 'Draft not found.' }, { status: 404, headers: PRIVATE });
	try {
		const found = await store.read(id);
		if (!found) return Response.json({ error: 'Draft not found.' }, { status: 404, headers: PRIVATE });
		if (found.document) return Response.json({ versions: hubDraftHistory(found.document, found.draft.id) }, { headers: PRIVATE });
		const config = draftsConfig(env);
		const versions = config && found.file ? await fileDraftHistory(config, found.file, fetch) : [];
		return Response.json({ versions }, { headers: PRIVATE });
	} catch (cause) {
		if (cause instanceof ProtocolError) return Response.json({ error: cause.message }, { status: cause.status, headers: PRIVATE });
		console.error(JSON.stringify({ event: 'draft_history_failed', error: cause instanceof Error ? cause.message : String(cause) }));
		return Response.json({ error: 'The draft’s history could not be read.' }, { status: 503, headers: PRIVATE });
	}
};
