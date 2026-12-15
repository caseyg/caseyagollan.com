import { PUBLICATION_URI } from '$lib/atproto';

/** Standard.site verification: the publication's AT-URI as plain text (`_headers` sets the type). */
export const prerender = true;
export const GET = () => new Response(PUBLICATION_URI, { headers: { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' } });
