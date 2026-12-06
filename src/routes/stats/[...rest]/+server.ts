import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const prerender = false;

/** The stats pages live under the posts; `/stats/people/` and the like lead there. */
export const GET: RequestHandler = ({ params, url }) => redirect(308, `/posts/stats/${params.rest ? `${params.rest.replace(/\/+$/, '')}/` : ''}${url.search}`);
