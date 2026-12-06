import { editorSession } from './publishing/syndication-editor';

/**
 * Who may see the people: the signed-in owner, and `?owner=demo` anywhere but production (a
 * preview, where sign-in may be off). Whose posts Casey likes and answers, put together, is the
 * owner's alone, so every route that sends it asks here first.
 */
export async function peopleViewer(request: Request, env: Parameters<typeof editorSession>[1] | undefined, url: URL) {
	const session = await editorSession(request, env ?? {}).catch(() => null);
	const demo = !session && url.hostname !== 'caseyagollan.com' && url.searchParams.get('owner') === 'demo';
	return { session, demo, allowed: !!session || demo };
}
