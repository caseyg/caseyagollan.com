import { error, fail, redirect } from '@sveltejs/kit';
import { renamedPermalink } from '$lib/server/renamed-posts';
import type { Actions, PageServerLoad } from './$types';
import { getGitHubPost, validPostParams } from '$lib/server/github-posts';
import { publishingConfig } from '$lib/server/publishing/config';
import { publicationRevision } from '$lib/server/publishing/publication';
import { ProtocolError } from '$lib/server/publishing/auth';
import { readPeople } from '$lib/server/people';
import { mentionPairs } from '$lib/mention-swap';
import type { FollowedAccount } from '$lib/social-text';
import follows from '$lib/data/social-follows.json';
import { extendEditorThreads } from '$lib/server/publishing/syndication-extend';
import { editorSession, editorDestinations, postPhotos, saveEditorThread, sendEditorDrafts, threadSource, validateEditorSubmission, type ChosenPhoto } from '$lib/server/publishing/syndication-editor';

export const prerender = false;

export const load: PageServerLoad = async ({ request, params, platform, setHeaders, fetch }) => {
 // Native form POSTs send Origin: null under no-referrer; preserve same-site origins.
 setHeaders({ 'cache-control': 'no-store', 'content-security-policy': "frame-ancestors 'none'; base-uri 'self'; form-action 'self'", 'referrer-policy': 'same-origin', 'x-robots-tag': 'noindex, nofollow' });
 if (!validPostParams(params)) error(404, 'Post not found');
 const session = await editorSession(request, platform?.env ?? {});
 if (!session) return { signedIn: false as const };
 const config = publishingConfig(platform?.env);
 if (!config) error(503, 'Publishing is unavailable.');
 try {
  const post = await getGitHubPost(params, fetch, config.token, config);
  if (!post) {
   const moved = await renamedPermalink(params, 'syndicate/');
   if (moved) redirect(308, moved);
   error(404, 'Post not found');
  }
  return { signedIn: true as const, csrf: session.csrf, revision: await publicationRevision(post), title: post.title, kind: post.type,
   postUrl: new URL(`/${params.year}/${params.month}/${params.day}/${params.slug}/`, config.me).href,
   destinations: await editorDestinations(config, post), photos: await postPhotos(config, post), source: await threadSource(config, post),
   // The same person's handle on each network, so a mention can be rewritten for the other one.
   mentions: mentionPairs((await readPeople(config.state).catch(() => null))?.people ?? [], follows.accounts as FollowedAccount[]) };
 } catch (cause) {
  if (cause instanceof ProtocolError) error(cause.status, cause.message);
  throw cause;
 }
};

/** The photos field is JSON: [{ url, alt, post, on }], the photos chosen for the social copies; `on` is the post in each network's thread. */
function photoChoice(value: string | null): unknown {
 if (value === null) return undefined;
 try { return JSON.parse(value); } catch { return 'invalid'; }
}
/** Chosen photos as the page shows them again after a failed send. */
function formPhotos(value: unknown): ChosenPhoto[] | undefined {
 return Array.isArray(value) && value.every(item => item && typeof item.url === 'string' && typeof item.alt === 'string') ? value.map(item => ({ url: item.url, alt: item.alt, ...(Number.isInteger(item.post) && item.post > 0 ? { post: item.post } : {}), ...(item.on && typeof item.on === 'object' ? { on: Object.fromEntries((['bluesky', 'mastodon'] as const).filter(service => Number.isInteger(item.on[service])).map(service => [service, item.on[service] as number])) } : {}) })) : undefined;
}

export const actions: Actions = {
 default: async ({ request, params, platform, fetch }) => {
  if (!validPostParams(params)) error(404, 'Post not found');
  const session = await editorSession(request, platform?.env ?? {});
  if (!session) return fail(401, { message: 'Sign in to syndicate this post.' });
  // The form has two threads of at most 20 posts and the photos' alt text, plus session and revision fields.
  const reader = request.body?.getReader();
  const chunks: Uint8Array[] = []; let size = 0;
  if (reader) while (true) {
   const { done, value } = await reader.read(); if (done) break;
   size += value.byteLength;
   if (size > 262144) { await reader.cancel(); return fail(413, { message: 'The drafts are too large.' }); }
   chunks.push(value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded') return fail(415, { message: 'Submit the syndication form.' });
  const values = new URLSearchParams(new TextDecoder().decode(bytes));
  // Each network's field repeats once per post of its thread.
  const drafts = { bluesky: values.getAll('bluesky'), mastodon: values.getAll('mastodon') };
  const photos = photoChoice(values.get('photos'));
  // Posts to add to copies already sent; a network left blank gets none.
  const more = { bluesky: values.getAll('more-bluesky'), mastodon: values.getAll('more-mastodon') };
  // Mastodon's content warning for each post, as written on the page; missing, the post's stay.
  const warning = values.has('warning-mastodon') ? values.getAll('warning-mastodon') : undefined;
  // Only Post sends. A form that doesn't say which button was pressed sends nothing.
  const intent = values.getAll('intent').find(Boolean);
  const adding = intent === 'extend';
  if (!adding && intent !== 'save' && intent !== 'send' && intent !== 'sync') return fail(422, { message: 'Choose Save thread or Post.', drafts, photos: formPhotos(photos), linked: values.has('linked'), targets: values.getAll('targets'), warning });
  try {
   await validateEditorSubmission(request, session, values.get('csrf'));
   const config = publishingConfig(platform?.env);
   if (!config) error(503, 'Publishing is unavailable.');
   const post = await getGitHubPost(params, fetch, config.token, config);
   if (!post) error(404, 'Post not found');
   // Save keeps the chosen networks' copies on the post for other clients without sending.
   const targets = values.getAll('targets');
   const shown = Object.fromEntries((['bluesky', 'mastodon'] as const).filter(service => !targets.length || targets.includes(service)).map(service => [service, drafts[service]]));
   if (adding) return { message: await extendEditorThreads(config, post, values.get('revision') ?? '', { bluesky: more.bluesky.filter(text => text.trim()), mastodon: more.mastodon.filter(text => text.trim()) }, { gitFetch: fetch }), drafts, photos: formPhotos(photos), linked: values.has('linked'), targets: values.getAll('targets') };
   const message = intent === 'save'
    ? await saveEditorThread(config, post, values.get('revision') ?? '', shown, photos, fetch, warning)
    : await sendEditorDrafts(config, post, values.get('revision') ?? '', values.getAll('targets'), drafts, { gitFetch: fetch, syncOnly: intent === 'sync', photos, warning });
   return { message, drafts, photos: formPhotos(photos), linked: values.has('linked'), targets: values.getAll('targets'), warning };
  } catch (cause) {
   if (cause instanceof ProtocolError) return fail(cause.status, { message: cause.message, drafts, photos: formPhotos(photos), linked: values.has('linked'), targets: values.getAll('targets'), warning, ...(adding ? { more } : {}) });
   console.warn(JSON.stringify({ event: 'syndication_editor_failed' }));
   return fail(503, { message: 'Syndication is temporarily unavailable. Reload before trying again.', drafts, photos: formPhotos(photos), linked: values.has('linked'), targets: values.getAll('targets'), warning, ...(adding ? { more } : {}) });
  }
 }
};
